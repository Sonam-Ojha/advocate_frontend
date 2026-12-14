/** Central list of route paths. Use these constants instead of string literals. */
export const paths = {
  home: '/',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  /** Opened from the password-reset email (backend FRONTEND_APP_URL). */
  resetPassword: '/reset-password',
  adminLogin: '/admin/login',
  forbidden: '/403',
  /** Client portal invitation link (backend FRONTEND_APP_URL + /invite/{token}). */
  invite: (token: string) => `/invite/${token}`,
  /** Phase 16: a published content page (FAQ, terms, privacy, …), public. */
  publicPage: (key: string) => `/pages/${key}`,

  advocate: {
    root: '/advocate',
    cases: '/advocate/cases',
    newCase: '/advocate/cases/new',
    case: (uuid: string) => `/advocate/cases/${uuid}`,
    /** The case's "Court" tab (Phase 12): court record, hearing history, orders, cause list. */
    caseCourt: (uuid: string) => `/advocate/cases/${uuid}?tab=court`,
    editCase: (uuid: string) => `/advocate/cases/${uuid}/edit`,
    hearings: '/advocate/hearings',
    /** Schedule a hearing; `caseUuid` preselects the case. */
    newHearing: (caseUuid?: string) => (caseUuid ? `/advocate/hearings/new?case=${caseUuid}` : '/advocate/hearings/new'),
    hearing: (uuid: string) => `/advocate/hearings/${uuid}`,
    editHearing: (uuid: string) => `/advocate/hearings/${uuid}/edit`,
    /** Court tracker (Phase 12): live court room board, my cause list, court directory (`tab` = list | courts). */
    courts: (tab?: string) => (tab ? `/advocate/courts?tab=${tab}` : '/advocate/courts'),
    courtRoom: (uuid: string) => `/advocate/courts/rooms/${uuid}`,
    tasks: '/advocate/tasks',
    /** New task; `caseUuid` preselects the case. */
    newTask: (caseUuid?: string) => (caseUuid ? `/advocate/tasks/new?case=${caseUuid}` : '/advocate/tasks/new'),
    editTask: (uuid: string) => `/advocate/tasks/${uuid}/edit`,
    /** Phase 15 quick action "Create reminder": a new task with a due date (the reminder follows it). */
    newReminder: '/advocate/tasks/new?reminder=1',
    clients: '/advocate/clients',
    newClient: '/advocate/clients/new',
    client: (uuid: string) => `/advocate/clients/${uuid}`,
    editClient: (uuid: string) => `/advocate/clients/${uuid}/edit`,
    documents: '/advocate/documents',
    /** Upload or scan; `caseUuid` preselects the case. */
    newDocument: (caseUuid?: string) => (caseUuid ? `/advocate/documents/new?case=${caseUuid}` : '/advocate/documents/new'),
    document: (uuid: string) => `/advocate/documents/${uuid}`,
    chambers: '/advocate/chambers',
    newChamber: '/advocate/chambers/new',
    /** Chamber detail; `tab` = members | invitations | roles | audit (overview when omitted). */
    chamber: (uuid: string, tab?: string) => (tab ? `/advocate/chambers/${uuid}?tab=${tab}` : `/advocate/chambers/${uuid}`),
    editChamber: (uuid: string) => `/advocate/chambers/${uuid}/edit`,
    chamberMember: (uuid: string, userUuid: string) => `/advocate/chambers/${uuid}/members/${userUuid}`,
    /** Legal AI assistant (Phase 09): conversation list, new conversation, one conversation. */
    ai: '/advocate/ai',
    newAiConversation: '/advocate/ai/new',
    aiConversation: (uuid: string) => `/advocate/ai/${uuid}`,
    /** Phase 15: a legal library entry opened from search (read-only; `section` = one section of an act). */
    aiLibraryEntry: (uuid: string, section?: string | null) => `/advocate/ai/library/${uuid}${section ? `?section=${encodeURIComponent(section)}` : ''}`,
    /** New conversation about a case / a document (Phase 10 deep links). */
    aiAboutCase: (caseUuid: string) => `/advocate/ai/new?case=${caseUuid}`,
    aiAboutDocument: (documentUuid: string) => `/advocate/ai/new?document=${documentUuid}`,
    /** Subscription (Phase 11): status, plans, payments and invoices (`tab` = plans | payments | invoices). */
    subscription: (tab?: string) => (tab ? `/advocate/subscription?tab=${tab}` : '/advocate/subscription'),
    subscriptionPayment: (uuid: string) => `/advocate/subscription/payments/${uuid}`,
    subscriptionInvoice: (uuid: string) => `/advocate/subscription/invoices/${uuid}`,
    /** Advocate network (Phase 13): find advocates, connections and requests (`tab` = connections | requests). */
    network: (tab?: string) => (tab ? `/advocate/network?tab=${tab}` : '/advocate/network'),
    networkProfile: '/advocate/network/profile',
    networkAdvocate: (uuid: string) => `/advocate/network/advocates/${uuid}`,
    /** Case referrals (Phase 13); `box` = sent (received when omitted). */
    referrals: (box?: string) => (box ? `/advocate/referrals?box=${box}` : '/advocate/referrals'),
    /** New referral; `advocate` preselects the recipient, `caseUuid` links one of the practice's cases. */
    newReferral: (options: { advocate?: string; caseUuid?: string } = {}) => {
      const query = new URLSearchParams()
      if (options.advocate) query.set('advocate', options.advocate)
      if (options.caseUuid) query.set('case', options.caseUuid)
      const text = query.toString()
      return text ? `/advocate/referrals/new?${text}` : '/advocate/referrals/new'
    },
    referral: (uuid: string) => `/advocate/referrals/${uuid}`,
    /** Client fees, income and expenses (Phase 13). */
    finance: '/advocate/finance',
    fees: '/advocate/finance/fees',
    /** Fees of one client or one case (list filters). */
    feesOf: (filter: { client?: string; caseUuid?: string }) =>
      filter.caseUuid ? `/advocate/finance/fees?case=${filter.caseUuid}` : `/advocate/finance/fees?client=${filter.client ?? ''}`,
    newFee: (options: { client?: string; caseUuid?: string } = {}) => {
      const query = new URLSearchParams()
      if (options.client) query.set('client', options.client)
      if (options.caseUuid) query.set('case', options.caseUuid)
      const text = query.toString()
      return text ? `/advocate/finance/fees/new?${text}` : '/advocate/finance/fees/new'
    },
    fee: (uuid: string) => `/advocate/finance/fees/${uuid}`,
    editFee: (uuid: string) => `/advocate/finance/fees/${uuid}/edit`,
    payments: '/advocate/finance/payments',
    /** Record a payment for an invoice (`fee`) or an advance for a client. */
    newPayment: (options: { fee?: string; client?: string } = {}) =>
      options.fee
        ? `/advocate/finance/payments/new?fee=${options.fee}`
        : options.client
          ? `/advocate/finance/payments/new?client=${options.client}`
          : '/advocate/finance/payments/new',
    payment: (uuid: string) => `/advocate/finance/payments/${uuid}`,
    /** Income and expense entries; `direction` = income | expense. */
    entries: (direction?: string) => (direction ? `/advocate/finance/entries?direction=${direction}` : '/advocate/finance/entries'),
    newEntry: (direction: 'income' | 'expense' = 'expense') => `/advocate/finance/entries/new?direction=${direction}`,
    editEntry: (uuid: string) => `/advocate/finance/entries/${uuid}/edit`,
    /** Reports; `tab` = outstanding | audit (summary when omitted). */
    financeReports: (tab?: string) => (tab ? `/advocate/finance/reports?tab=${tab}` : '/advocate/finance/reports'),
    financeSettings: '/advocate/finance/settings',
    /** Messages (Phase 14): inbox (`tab` = groups | community), one conversation, groups. */
    chat: '/advocate/chat',
    /** The chat page with the new-chat contact picker open (dashboard "New message"). */
    newChat: '/advocate/chat?new=1',
    chatTab: (tab: string) => `/advocate/chat?tab=${tab}`,
    conversation: (uuid: string) => `/advocate/chat/${uuid}`,
    newGroup: '/advocate/chat/groups/new',
    discoverGroups: '/advocate/chat/groups/discover',
    groupInfo: (uuid: string) => `/advocate/chat/groups/${uuid}`,
    /** Advocate community (Phase 14): feed (filters in the query string), one post, new / edit post. */
    community: (query?: string) => (query ? `/advocate/community?${query}` : '/advocate/community'),
    communityPost: (uuid: string) => `/advocate/community/posts/${uuid}`,
    newCommunityPost: '/advocate/community/posts/new',
    editCommunityPost: (uuid: string) => `/advocate/community/posts/${uuid}/edit`,
    settings: '/advocate/settings',
    /** Phase 15: universal search results (`q`, `type`, `page` in the query string). */
    search: '/advocate/search',
    /** Phase 15: notification centre (all in-app notifications, read / unread filter). */
    notifications: '/advocate/notifications',
    /** Phase 15: help and support. */
    help: '/advocate/help',
    /** Phase 16: live announcements, my support tickets and my feedback (linked from Help). */
    announcements: '/advocate/announcements',
    support: '/advocate/support',
    newSupportTicket: '/advocate/support/new',
    supportTicket: (uuid: string) => `/advocate/support/${uuid}`,
    feedback: '/advocate/feedback',
    // Phase 18: the feature board (vote on requested features, see what is coming).
    featureBoard: '/advocate/feature-board',
    newFeedback: '/advocate/feedback/new',
    feedbackItem: (uuid: string) => `/advocate/feedback/${uuid}`,
    /** Phase 16: my moderation appeals (restrictions and removed posts or comments). */
    appeals: '/advocate/appeals',
    /** Phase 17 group C: "Invite and earn" — my platform referral code, invites and rewards (not the case referrals above). */
    invite: '/advocate/invite',
  },
  /**
   * No client portal on the website (#190): clients use the mobile app only. A client signed in on the website (or sent to an old
   * /client link) sees this page, which points to the app.
   */
  clientApp: '/client-app',
  admin: {
    root: '/admin',
    users: '/admin/users',
    /** AI providers, platform AI settings and usage (Phase 09). */
    ai: '/admin/ai',
    aiProviders: '/admin/ai/providers',
    aiSettings: '/admin/ai/settings',
    aiUsage: '/admin/ai/usage',
    /** Legal reference library: acts and judgments imported from official sources (Phase 10). */
    aiLibrary: '/admin/ai/library',
    /** Subscriptions and billing (Phase 11); `tab` = subscribers | plans | payments | audit | settings. */
    billing: (tab?: string) => (tab ? `/admin/billing?tab=${tab}` : '/admin/billing'),
    billingSubscriber: (uuid: string) => `/admin/billing/subscribers/${uuid}`,
    /** Court tracker console (Phase 12); `tab` = providers | directory | reporters | reports | settings. */
    courts: (tab?: string) => (tab ? `/admin/courts?tab=${tab}` : '/admin/courts'),
    /** Community moderation (Phase 14); `tab` = reports | posts | users | history | guidelines | categories. */
    moderation: (tab?: string) => (tab ? `/admin/moderation?tab=${tab}` : '/admin/moderation'),
    moderationReport: (uuid: string) => `/admin/moderation/reports/${uuid}`,
    moderationUser: (uuid: string) => `/admin/moderation/users/${uuid}`,
    settings: '/admin/settings',
    notifications: '/admin/notifications',
    // Phase 16: Super Admin console modules.
    advocates: '/admin/advocates',
    advocate: (uuid: string) => `/admin/advocates/${uuid}`,
    verification: '/admin/verification',
    verificationRequest: (uuid: string) => `/admin/verification/${uuid}`,
    clients: '/admin/clients',
    client: (uuid: string) => `/admin/clients/${uuid}`,
    deletionRequests: '/admin/deletion-requests',
    features: '/admin/features',
    // Phase 18: remote configuration and platform control.
    appControl: '/admin/app-control',
    featureBoard: '/admin/feature-board',
    featureRequest: (uuid: string) => `/admin/feature-board/${uuid}`,
    campaigns: (tab?: string) => (tab ? `/admin/campaigns?tab=${tab}` : '/admin/campaigns'),
    campaignNew: '/admin/campaigns/new',
    campaign: (uuid: string) => `/admin/campaigns/${uuid}`,
    integrations: '/admin/integrations',
    complimentary: '/admin/complimentary',
    announcements: '/admin/announcements',
    announcement: (uuid: string) => `/admin/announcements/${uuid}`,
    pages: '/admin/pages',
    page: (key: string) => `/admin/pages/${key}`,
    support: '/admin/support',
    supportTicket: (uuid: string) => `/admin/support/${uuid}`,
    feedback: '/admin/feedback',
    feedbackItem: (uuid: string) => `/admin/feedback/${uuid}`,
    appeals: '/admin/moderation/appeals',
    appeal: (uuid: string) => `/admin/moderation/appeals/${uuid}`,
    admins: '/admin/admins',
    roles: '/admin/roles',
    audit: '/admin/audit',
    // Phase 17 (docs/BUSINESS_ANALYTICS.md, group D1): Growth and Business Analytics pages.
    // Phase 17 group C (docs/REFERRAL_AND_REWARDS.md): platform referral program, analytics and rewards.
    referralProgram: '/admin/referrals',
    referralAnalytics: '/admin/referrals/analytics',
    referralRewards: '/admin/referrals/rewards',
    analyticsGrowth: '/admin/analytics/growth',
    analyticsEngagement: '/admin/analytics/engagement',
    analyticsFeatures: '/admin/analytics/features',
    analyticsAiCost: '/admin/analytics/ai-cost',
    analyticsProfitability: '/admin/analytics/profitability',
    // Phase 17 group D2: revenue dashboard, subscription metrics and scheduled reports.
    analyticsRevenue: '/admin/analytics/revenue',
    analyticsSubscriptions: '/admin/analytics/subscriptions',
    reports: '/admin/reports',
    expenses: '/admin/expenses',
    // Phase 17 (docs/SUBSCRIPTION_MANAGEMENT.md): Subscription Management.
    subscriptionDashboard: '/admin/subscriptions',
    subscriptionsActive: '/admin/subscriptions/active',
    subscriptionsTrials: '/admin/subscriptions/trials',
    subscriptionsExpiring: '/admin/subscriptions/expiring',
    subscription: (uuid: string) => `/admin/subscriptions/${uuid}`,
    plans: '/admin/plans',
    newPlan: '/admin/plans/new',
    plan: (uuid: string) => `/admin/plans/${uuid}`,
    editPlan: (uuid: string) => `/admin/plans/${uuid}/edit`,
    freeLaunch: '/admin/free-launch',
    // Phase 17 group B (docs/PAYMENT_ARCHITECTURE.md, docs/BILLING_AND_INVOICES.md): Payments and Billing, Coupons.
    transactions: '/admin/payments',
    failedPayments: '/admin/payments/failed',
    refunds: (tab?: string) => (tab ? `/admin/payments/refunds?tab=${tab}` : '/admin/payments/refunds'),
    payment: (uuid: string) => `/admin/payments/${uuid}`,
    paymentProviders: '/admin/payments/providers',
    invoices: '/admin/invoices',
    invoice: (uuid: string) => `/admin/invoices/${uuid}`,
    billingSettings: '/admin/billing-settings',
    coupons: '/admin/coupons',
    newCoupon: '/admin/coupons/new',
    coupon: (uuid: string) => `/admin/coupons/${uuid}`,
    editCoupon: (uuid: string) => `/admin/coupons/${uuid}/edit`,
    // Phase 19 (W1): Security center (docs/SECURITY_CENTER.md).
    securityAlerts: '/admin/security/alerts',
    securityAlert: (uuid: string) => `/admin/security/alerts/${uuid}`,
    securitySessions: '/admin/security/sessions',
    securityTwoFactor: '/admin/security/two-factor',
    // Phase 19 (W2): System operations (docs/SYSTEM_OPERATIONS.md).
    systemHealth: '/admin/system/health',
    systemBackups: '/admin/system/backups',
    systemErrors: '/admin/system/errors',
    systemError: (uuid: string) => `/admin/system/errors/${uuid}`,
    systemStorage: '/admin/system/storage',
    systemRateLimits: '/admin/system/rate-limits',
    systemThresholds: '/admin/system/security-thresholds',
  },
} as const
