export function recipientValid(recipient) {
  return /^\+[1-9]\d{7,14}$/.test(recipient)
}

export function createSms(feederIndex, reason, measurements, threshold, healthyFeederIndex) {
  return [
    'EMBEDNOVA ALERT',
    '',
    `WARNING: ${reason} DETECTED.`,
    `Feeder: ${feederIndex}`,
    `Measured Current: ${measurements.current.toFixed(2)} A`,
    `Threshold: ${threshold.toFixed(2)} A`,
    `Measured Voltage: ${measurements.voltage.toFixed(2)} V`,
    `Action: Relay ${feederIndex} isolated.`,
    `Feeder ${healthyFeederIndex}: Operating normally.`,
    '',
    'Please inspect the affected feeder.',
  ].join('\n')
}

export async function sendRealSmsIfEnabled(recipient, content, { realSMS = false, confirmation = '' } = {}) {
  if (realSMS !== true || confirmation !== 'SEND_REAL_SMS') {
    return { attempted: false, status: 'DISABLED', delivered: false }
  }
  if (!recipientValid(recipient)) {
    return { attempted: true, status: 'FAILED', delivered: false, error: 'Invalid recipient number' }
  }
  const accountSid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const from = process.env.TWILIO_FROM || process.env.TWILIO_FROM_NUMBER
  if (!accountSid || !authToken || !from) {
    return { attempted: false, status: 'FAILED', delivered: false, error: 'Provider credentials unavailable' }
  }
  try {
    const body = new URLSearchParams({ To: recipient, From: from, Body: content })
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    })
    if (!response.ok) {
      return { attempted: true, status: 'FAILED', delivered: false, error: `Provider HTTP ${response.status}` }
    }
    const data = await response.json()
    return {
      attempted: true,
      status: data.status === 'failed' || data.status === 'undelivered' ? 'FAILED' : 'DELIVERED',
      delivered: data.status === 'queued' || data.status === 'sent' || data.status === 'delivered',
    }
  } catch (error) {
    return { attempted: true, status: 'FAILED', delivered: false, error: String(error.message || error) }
  }
}
