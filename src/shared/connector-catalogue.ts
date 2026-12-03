/**
 * Services with a guided setup (decisions §76). Each is the vendor's own MCP
 * server, signed in as the user; addresses and sign-in were checked against
 * the vendor's own docs on 3 Dec 2026 (external-services.md). Nothing goes
 * through a middleman or through us.
 */
export interface CatalogueEntry {
  id: string
  name: string
  what: string
  kind: 'http' | 'mail' | 'calendar'
  /** The vendor's server; a mailbox's server for mail. */
  url?: string
  /** Signing in happens in the browser, or with a token, password or address the user makes. */
  auth: 'signin' | 'token' | 'password' | 'address'
  /** Where the user makes it. */
  link?: string
  steps: string[]
  /** What the plan or an administrator must allow. */
  needs?: string
}

const signin = (
  id: string,
  name: string,
  what: string,
  url: string,
  needs?: string
): CatalogueEntry => ({
  id,
  name,
  what,
  kind: 'http',
  url,
  auth: 'signin',
  steps: [`Your browser opens ${name}'s own sign-in page. Choose what Titan117 may use.`],
  ...(needs ? { needs } : {})
})

export const CATALOGUE: CatalogueEntry[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    what: 'Read your inbox, and start things when a mail arrives',
    kind: 'mail',
    url: 'imap.gmail.com',
    auth: 'password',
    link: 'https://myaccount.google.com/apppasswords',
    steps: [
      'Turn on 2-Step Verification in your Google account, if it is off.',
      'Make an app password named Titan117 and paste it here.'
    ],
    needs: 'Not for work or school accounts whose administrator has turned app passwords off.'
  },
  {
    id: 'icloud-mail',
    name: 'iCloud Mail',
    what: 'Read your inbox, and start things when a mail arrives',
    kind: 'mail',
    url: 'imap.mail.me.com',
    auth: 'password',
    link: 'https://account.apple.com',
    steps: ['Under Sign-In and Security, make an app-specific password and paste it here.']
  },
  {
    id: 'yahoo-mail',
    name: 'Yahoo Mail',
    what: 'Read your inbox, and start things when a mail arrives',
    kind: 'mail',
    url: 'imap.mail.yahoo.com',
    auth: 'password',
    link: 'https://login.yahoo.com/account/security',
    steps: ['Make an app password named Titan117 and paste it here.']
  },
  {
    id: 'other-mail',
    name: 'Another mailbox',
    what: 'A company mailbox that allows IMAP',
    kind: 'mail',
    auth: 'password',
    steps: ["Ask your mail provider for its IMAP server's name and an app password."],
    needs: 'Not Outlook or Microsoft 365: they no longer accept passwords.'
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    what: 'See what is on, and start things before an event',
    kind: 'calendar',
    auth: 'address',
    link: 'https://calendar.google.com/calendar/r/settings',
    steps: [
      'Choose the calendar under "Settings for my calendars", then "Integrate calendar".',
      'Copy "Secret address in iCal format" and paste it here.'
    ],
    needs: 'A work account may hide it; ask its administrator.'
  },
  {
    id: 'outlook-calendar',
    name: 'Outlook Calendar',
    what: 'See what is on, and start things before an event',
    kind: 'calendar',
    auth: 'address',
    link: 'https://outlook.live.com/calendar/',
    steps: [
      'Settings, Calendar, Shared calendars, then "Publish a calendar" with all details.',
      'Copy the ICS link and paste it here. Anyone with that link can read the calendar.'
    ]
  },
  {
    id: 'other-calendar',
    name: 'Another calendar',
    what: 'Any calendar with an ICS or webcal address',
    kind: 'calendar',
    auth: 'address',
    steps: ["Paste the calendar's ICS address."]
  },
  signin('notion', 'Notion', 'Pages and databases', 'https://mcp.notion.com/mcp'),
  signin(
    'atlassian',
    'Jira and Confluence',
    'Issues, boards and pages',
    'https://mcp.atlassian.com/v2/mcp',
    'An administrator can limit which apps may sign in.'
  ),
  signin('clickup', 'ClickUp', 'Tasks and docs', 'https://mcp.clickup.com/mcp'),
  signin('todoist', 'Todoist', 'Tasks and projects', 'https://ai.todoist.net/mcp'),
  signin(
    'airtable',
    'Airtable',
    'Bases and records',
    'https://mcp.airtable.com/mcp',
    'An enterprise administrator may have to allow it.'
  ),
  signin('linear', 'Linear', 'Issues and projects', 'https://mcp.linear.app/mcp'),
  signin(
    'stripe',
    'Stripe',
    'Customers, payments and invoices',
    'https://mcp.stripe.com',
    'An administrator can turn it off in the Dashboard.'
  ),
  signin('paypal', 'PayPal', 'Invoices and payments', 'https://mcp.paypal.com/http'),
  signin(
    'intercom',
    'Intercom',
    'Conversations and contacts',
    'https://mcp.intercom.com/mcp',
    'For a workspace in the EU, add https://mcp.eu.intercom.com/mcp as another service.'
  ),
  signin(
    'klaviyo',
    'Klaviyo',
    'Campaigns, lists and profiles',
    'https://mcp.klaviyo.com/mcp',
    'You need to be an Owner, Admin or Manager.'
  ),
  signin('mailerlite', 'MailerLite', 'Subscribers and campaigns', 'https://mcp.mailerlite.com/mcp'),
  signin('attio', 'Attio', 'Your CRM: people, companies, deals', 'https://mcp.attio.com/mcp'),
  signin('calendly', 'Calendly', 'Bookings and event types', 'https://mcp.calendly.com'),
  signin('typeform', 'Typeform', 'Forms and answers', 'https://api.typeform.com/mcp'),
  signin('webflow', 'Webflow', 'Sites and content', 'https://mcp.webflow.com/mcp'),
  signin('wix', 'Wix', 'Sites, stores and bookings', 'https://mcp.wix.com/mcp'),
  {
    id: 'github',
    name: 'GitHub',
    what: 'Repositories, issues and pull requests',
    kind: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    auth: 'token',
    link: 'https://github.com/settings/personal-access-tokens/new',
    steps: [
      'Make a fine-grained personal access token with only the repositories and permissions you need.',
      'Paste it here.'
    ]
  }
]
