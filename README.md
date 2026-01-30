# Social Media Content Packs - Setup Guide

A complete SaaS platform for selling AI-generated social media content packs to small businesses.

## Features

- 🎨 Modern, responsive landing page
- 💳 Stripe payment integration
- 🤖 AI content generation with OpenAI
- 📧 Automated email delivery
- ✅ Complete purchase flow (checkout → payment → generation → delivery)

## Tech Stack

- **Frontend**: HTML, CSS, Vanilla JavaScript
- **Backend**: Express.js, Node.js
- **Payment**: Stripe Checkout + Webhooks
- **AI**: Anthropic Claude (Sonnet 4)
- **Email**: Nodemailer (SMTP)

## Prerequisites

- Node.js 18+ installed
- Stripe account ([signup here](https://dashboard.stripe.com/register))
- Anthropic API account ([get API key](https://console.anthropic.com/settings/keys))
- Email SMTP credentials (Gmail, SendGrid, or AWS SES)

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```env
PORT=4242
BASE_URL=http://localhost:4242

# Get from https://dashboard.stripe.com/apikeys
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Get from https://console.anthropic.com/settings/keys
ANTHROPIC_API_KEY=sk-ant-...

# Email settings (example with Gmail)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-specific-password
FROM_EMAIL=noreply@yoursite.com
```

### 3. Set Up Stripe Webhook

For local development, use Stripe CLI:

```bash
# Install Stripe CLI
# macOS: brew install stripe/stripe-cli/stripe
# Windows/Linux: https://stripe.com/docs/stripe-cli

# Login to Stripe
stripe login

# Forward webhooks to local server
stripe listen --forward-to localhost:4242/api/stripe-webhook
```

Copy the webhook signing secret (`whsec_...`) to your `.env` file.

### 4. Run the Server

```bash
npm start
```

Visit `http://localhost:4242`

## Project Structure

```
.
├── server.js              # Express backend
├── public/
│   ├── index.html         # Landing page
│   ├── success.html       # Payment success page
│   ├── cancel.html        # Payment cancelled page
│   ├── styles.css         # Styles
│   └── app.js            # Frontend JavaScript
├── .env                   # Environment variables (don't commit!)
├── .env.example          # Example env file
└── package.json          # Dependencies
```

## Email Setup Options

### Gmail (Easiest for Testing)

1. Enable 2-factor authentication
2. Generate app-specific password: https://myaccount.google.com/apppasswords
3. Use these settings:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your-email@gmail.com
   SMTP_PASS=your-16-char-app-password
   ```

### SendGrid (Recommended for Production)

1. Sign up at sendgrid.com
2. Create API key
3. Use these settings:
   ```
   SMTP_HOST=smtp.sendgrid.net
   SMTP_PORT=587
   SMTP_USER=apikey
   SMTP_PASS=your-sendgrid-api-key
   ```

### AWS SES (Scalable Production)

1. Verify domain in AWS SES
2. Create SMTP credentials
3. Use your region's SMTP endpoint

## Testing the Flow

1. **Fill form** on homepage with test data
2. **Click "Pay & Get Content Pack"**
3. **Use Stripe test card**: `4242 4242 4242 4242`
4. **Check email** for content pack (5-10 min generation time)

## Deployment

### Deploy to Railway (Recommended)

1. Create account at [railway.app](https://railway.app)
2. Install Railway CLI:
   ```bash
   npm install -g @railway/cli
   ```
3. Login and deploy:
   ```bash
   railway login
   railway init
   railway up
   ```
4. Add environment variables in Railway dashboard
5. Set production webhook in Stripe dashboard

### Deploy to Render

1. Create account at [render.com](https://render.com)
2. Connect GitHub repo
3. Create new Web Service
4. Add environment variables
5. Deploy!

### Important: Production Webhook Setup

After deployment, configure Stripe webhook:

1. Go to Stripe Dashboard → Webhooks
2. Add endpoint: `https://yourdomain.com/api/stripe-webhook`
3. Select event: `checkout.session.completed`
4. Copy webhook secret to your production env vars

## Customization

### Pricing

Edit prices in `server.js`:

```javascript
const priceMap = {
  "1_month": 4900,     // $49.00
  "3_months": 12900,   // $129.00
  "6_months": 22900    // $229.00
};
```

And in `app.js`:

```javascript
const PRICES = {
  '1_month': '$49',
  '3_months': '$129',
  '6_months': '$229'
};
```

### Professions

Edit dropdown in `index.html`:

```html
<select id="profession">
  <option>Your Profession Here</option>
  <!-- Add more -->
</select>
```

### Branding

- Update colors in `styles.css` (`:root` variables)
- Change logo/business name in HTML files
- Customize email template in `server.js` (`packToHtml` function)

## Troubleshooting

**Webhook not firing:**
- Check Stripe CLI is running: `stripe listen`
- Verify webhook secret matches `.env`

**Email not sending:**
- Test SMTP credentials manually
- Check spam folder
- Verify FROM_EMAIL domain

**OpenAI errors:**
- Ensure API key is valid
- Check billing/credits in OpenAI dashboard
- Model name is correct: `gpt-4.1-mini`

**Payment works but no email:**
- Check server logs for errors
- Verify webhook endpoint is accessible
- Test email config separately

## Support

- Stripe Docs: https://stripe.com/docs
- OpenAI Docs: https://platform.openai.com/docs
- Nodemailer: https://nodemailer.com

## License

MIT - Feel free to use for your own business!
