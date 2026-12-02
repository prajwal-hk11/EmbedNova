export const REAL_SMS_CONFIRMATION = 'SEND_REAL_SMS';

export class SmsService {
  constructor({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
    this.env = env;
    this.fetchImpl = fetchImpl;
    this.history = [];
    this.lastProviderStatus = 'disabled';
  }

  async notify(message, {
    realSMS = false,
    confirmation = '',
    timestampMs = Date.now(),
    namespace = 'dc',
  } = {}) {
    const record = {
      id: this.history.length + 1,
      timestamp_ms: timestampMs,
      namespace,
      message,
      recipient: null,
      content: message,
      mode: 'simulated',
      status: 'simulated',
      provider: null
    };

    this.history.push(record);
    const optedIn = realSMS === true && confirmation === REAL_SMS_CONFIRMATION;
    const credentials = this.getCredentials();
    const enabled = this.env.SMS_ENABLED === 'true';
    if (credentials) record.recipient = credentials.to;

    if (!optedIn || !enabled || !credentials || typeof this.fetchImpl !== 'function') {
      this.lastProviderStatus = !enabled ? 'disabled' : credentials ? 'disabled' : 'not_configured';
      return { ...record };
    }

    record.mode = 'real';
    record.provider = 'twilio';
    try {
      const body = new URLSearchParams({
        To: credentials.to,
        From: credentials.from,
        Body: message
      });
      const response = await this.fetchImpl(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(credentials.accountSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${credentials.accountSid}:${credentials.authToken}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body
        }
      );
      if (!response.ok) {
        throw new Error(`Twilio returned HTTP ${response.status}`);
      }
      let providerStatus = 'sent'
      try {
        const providerResult = await response.json()
        if (providerResult.status === 'delivered') providerStatus = 'delivered'
        else if (providerResult.status === 'failed' || providerResult.status === 'undelivered') providerStatus = 'failed'
        else providerStatus = 'sent'
      } catch {
        providerStatus = 'sent'
      }
      record.status = providerStatus
      this.lastProviderStatus = providerStatus
    } catch (error) {
      record.status = 'failed';
      record.error = error.message;
      this.lastProviderStatus = 'failed';
    }
    return { ...record };
  }

  getCredentials() {
    const accountSid = this.env.TWILIO_ACCOUNT_SID;
    const authToken = this.env.TWILIO_AUTH_TOKEN;
    const from = this.env.TWILIO_PHONE_NUMBER || this.env.TWILIO_FROM || this.env.TWILIO_FROM_NUMBER;
    const to = this.env.SMS_TO_NUMBER || this.env.TWILIO_TO;
    if (!accountSid || !authToken || !from || !to) {
      return null;
    }
    return { accountSid, authToken, from, to };
  }

  status({ namespace } = {}) {
    const configured = Boolean(this.getCredentials());
    const historyCount = namespace === undefined
      ? this.history.length
      : this.history.filter(record => record.namespace === namespace).length;
    return {
      enabled: configured && this.env.SMS_ENABLED === 'true',
      provider: configured ? 'twilio' : null,
      provider_status: this.lastProviderStatus,
      real_sms_requires_opt_in: true,
      confirmation_required: true,
      history_count: historyCount
    };
  }
}

