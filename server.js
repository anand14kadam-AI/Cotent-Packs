import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Stripe from "stripe";
import nodemailer from "nodemailer";
import Anthropic from "@anthropic-ai/sdk";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
app.use(cors());

// Stripe needs raw body for webhook verification, so we add JSON middleware after webhook route.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve frontend
app.use(express.static(path.join(__dirname, "public")));

// --- Helpers ---
function packToPosts(packType) {
  if (packType === "1_month") return 30;
  if (packType === "3_months") return 90;
  if (packType === "6_months") return 180;
  return 30;
}

function buildSystemPrompt() {
  // Strict JSON output requirement for easy parsing/emailing.
  return `You are SocialContentPackGPT, an AI engine that generates done-for-you social media content packs for small business owners.
Return VALID JSON ONLY. No markdown. No extra text. No preamble.

Rules:
- Content pack types: 1_month=30 posts, 3_months=90, 6_months=180
- Each post: theme, hook, script (20–45 sec spoken), cta, caption, hashtags(5–10)
- Adapt to: profession, sub_niche (optional), language, brand_tone, target_audience, location (optional)
- Avoid medical/legal claims; keep educational/general.
- Make content engaging, scroll-stopping, and platform-optimized for Reels/Shorts/TikTok
- Use proven viral formats: myths, mistakes, FAQs, stories, before/after, day-in-life
- Scripts should be conversational, not salesy

Output schema:
{
  "profession": "...",
  "sub_niche": "...",
  "content_pack_type": "...",
  "total_posts": N,
  "language": "...",
  "brand_tone": "...",
  "target_audience": "...",
  "location": "...",
  "posts": [
    {
      "post_number": 1,
      "theme": "education|myth_busting|FAQ|mistakes|story|testimonial_style|tips|day_in_life|before_after",
      "hook": "...",
      "script": "...",
      "cta": "...",
      "caption": "...",
      "hashtags": ["#...", "..."]
    }
  ]
}
Ensure total_posts equals posts.length.`;
}

async function generatePack(input) {
  const total = packToPosts(input.content_pack_type);

  const userPrompt = {
    profession: input.profession,
    sub_niche: input.sub_niche || "",
    content_pack_type: input.content_pack_type,
    language: input.language || "English",
    brand_tone: input.brand_tone || "friendly and professional",
    target_audience: input.target_audience || "local clients",
    location: input.location || "",
    total_posts: total
  };

  // Use Claude API
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",  // Latest Claude Sonnet
    max_tokens: 16000,  // Enough for large content packs
    temperature: 1,
    messages: [
      {
        role: "user",
        content: buildSystemPrompt() + "\n\nGenerate the content pack now using these inputs:\n" + JSON.stringify(userPrompt, null, 2)
      }
    ]
  });

  // Extract text from Claude's response
  const text = message.content[0].text;
  if (!text) throw new Error("No text returned from Claude.");

  // Parse JSON - Claude is good at returning clean JSON
  let data;
  try {
    // Remove any markdown code blocks if present
    const cleanText = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    data = JSON.parse(cleanText);
  } catch (e) {
    console.error("Claude response:", text);
    throw new Error("Claude returned non-JSON output: " + e.message);
  }

  if (!data.posts || data.posts.length !== total) {
    throw new Error(`Generated posts mismatch: expected ${total}, got ${data.posts?.length || 0}`);
  }

  return data;
}

async function sendEmail({ to, subject, html }) {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });

  await transporter.sendMail({
    from: process.env.FROM_EMAIL,
    to,
    subject,
    html
  });
}

function packToHtml(packJson) {
  const escape = (s) =>
    String(s || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");

  const postsHtml = packJson.posts
    .map((p) => {
      const hashtags = Array.isArray(p.hashtags) ? p.hashtags.join(" ") : "";
      return `
        <hr/>
        <h3>Post #${p.post_number} — ${escape(p.theme)}</h3>
        <p><b>Hook:</b> ${escape(p.hook)}</p>
        <p><b>Script:</b><br/>${escape(p.script).replaceAll("\n", "<br/>")}</p>
        <p><b>CTA:</b> ${escape(p.cta)}</p>
        <p><b>Caption:</b> ${escape(p.caption)}</p>
        <p><b>Hashtags:</b> ${escape(hashtags)}</p>
      `;
    })
    .join("");

  return `
    <div style="font-family:Arial, sans-serif; line-height:1.5">
      <h2>Your Social Media Content Pack is Ready 🚀</h2>
      <p><b>Profession:</b> ${escape(packJson.profession)}</p>
      <p><b>Pack:</b> ${escape(packJson.content_pack_type)} | <b>Total Posts:</b> ${escape(packJson.total_posts)}</p>
      ${packJson.location ? `<p><b>Location:</b> ${escape(packJson.location)}</p>` : ""}
      ${postsHtml}
      <p style="margin-top:24px">If you want custom editing or a premium pack, reply to this email.</p>
    </div>
  `;
}

// --- Routes ---

// Create Stripe Checkout session
app.use(express.json());

app.post("/api/create-checkout-session", async (req, res) => {
  try {
    const { profession, sub_niche, content_pack_type, buyer_email, language, brand_tone, target_audience, location } =
      req.body || {};

    if (!profession || !content_pack_type || !buyer_email) {
      return res.status(400).json({ error: "Missing required fields." });
    }

    // Simple pricing (edit as you want)
    const priceMap = {
      "1_month": 4900,     // $49.00
      "3_months": 12900,   // $129.00
      "6_months": 22900    // $229.00
    };
    const amount = priceMap[content_pack_type] ?? priceMap["1_month"];

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: buyer_email,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Social Media Content Pack (${content_pack_type}) - ${profession}`
            },
            unit_amount: amount
          },
          quantity: 1
        }
      ],
      success_url: `${process.env.BASE_URL}/success.html`,
      cancel_url: `${process.env.BASE_URL}/cancel.html`,
      metadata: {
        profession,
        sub_niche: sub_niche || "",
        content_pack_type,
        buyer_email,
        language: language || "English",
        brand_tone: brand_tone || "friendly and professional",
        target_audience: target_audience || "local clients",
        location: location || ""
      }
    });

    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Stripe webhook must use raw body
app.post("/api/stripe-webhook", express.raw({ type: "application/json" }), async (req, res) => {
  let event;

  try {
    const sig = req.headers["stripe-signature"];
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Payment completed
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;

    try {
      const input = {
        profession: session.metadata.profession,
        sub_niche: session.metadata.sub_niche,
        content_pack_type: session.metadata.content_pack_type,
        buyer_email: session.metadata.buyer_email,
        language: session.metadata.language,
        brand_tone: session.metadata.brand_tone,
        target_audience: session.metadata.target_audience,
        location: session.metadata.location
      };

      console.log("🤖 Generating content pack with Claude...");
      const pack = await generatePack(input);
      const html = packToHtml(pack);

      await sendEmail({
        to: input.buyer_email,
        subject: "Your Social Media Content Pack is Ready! 🚀",
        html
      });

      console.log("✅ Pack generated + emailed to:", input.buyer_email);
    } catch (err) {
      console.error("❌ Failed to generate/email pack:", err.message);
      console.error(err);
    }
  }

  res.json({ received: true });
});

app.get("/health", (req, res) => res.json({ ok: true }));

const port = process.env.PORT || 4242;
app.listen(port, () => console.log(`🚀 Server running on http://localhost:${port}`));
