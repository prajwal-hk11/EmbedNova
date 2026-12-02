import './load-env.js';
import http from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACDistributionSimulator } from './ac-simulator.js';
import { EmbedNovaSimulator } from './simulator.js';
import { REAL_SMS_CONFIRMATION, SmsService } from './sms.js';

const BODY_LIMIT_BYTES = 1024 * 1024;

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  response.end(JSON.stringify(value));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > BODY_LIMIT_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        request.destroy();
      }
    });
    request.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON'), { statusCode: 400 }));
      }
    });
    request.on('error', reject);
  });
}

export function createServer({
  simulator = new EmbedNovaSimulator(),
  acSimulator = new ACDistributionSimulator(),
  smsService = simulator.smsService || new SmsService(),
  tickMs = simulator.tickMs,
  acTickMs = acSimulator.tickMs,
} = {}) {
  simulator.smsService = smsService;
  acSimulator.smsService = smsService;
  let realSMSOptIn = false;
  let confirmation = '';

  const server = http.createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }

    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET') {
      if (path === '/api/health') {
        return sendJson(response, 200, { system: 'EMBEDNOVA', healthy: true, simulation: true });
      }
      if (path === '/api/ac/health') {
        return sendJson(response, 200, { system: 'EMBEDNOVA AC', healthy: true, simulation: true });
      }
      if (path === '/api/ac/status' || path === '/api/ac/readings') {
        return sendJson(response, 200, acSimulator.status());
      }
      if (path === '/api/ac/events') return sendJson(response, 200, acSimulator.events);
      if (path === '/api/ac/sms/history') {
        return sendJson(response, 200, smsService.history.filter(record => record.namespace === 'ac'));
      }
      if (path === '/api/ac/sms/status') {
        return sendJson(response, 200, smsService.status({ namespace: 'ac' }));
      }
      if (path === '/api/status' || path === '/api/readings') {
        return sendJson(response, 200, simulator.status());
      }
      if (path === '/api/events') return sendJson(response, 200, simulator.events);
      if (path === '/api/sms/history') {
        return sendJson(response, 200, smsService.history.filter(record => record.namespace !== 'ac'));
      }
      if (path === '/api/sms/status') {
        return sendJson(response, 200, smsService.status({ namespace: 'dc' }));
      }
      return sendJson(response, 404, { error: 'Not found' });
    }

    if (request.method !== 'POST') {
      return sendJson(response, 405, { error: 'Method not allowed' });
    }

    let body;
    try {
      body = await readJson(request);
    } catch (error) {
      return sendJson(response, error.statusCode || 400, { error: error.message });
    }

    try {
      if (body.realSMS === true && body.confirmation === REAL_SMS_CONFIRMATION) {
        realSMSOptIn = true;
        confirmation = body.confirmation;
      }

      if (path === '/api/ac/scenario') {
        if (typeof body.scenario !== 'string') {
          return sendJson(response, 400, { error: 'scenario is required' });
        }
        acSimulator.applyScenario(body.scenario, body);
        acSimulator.start();
        return sendJson(response, 200, acSimulator.status());
      }
      if (path === '/api/ac/thresholds') {
        const thresholds = acSimulator.setThresholds(body.thresholds ?? body);
        return sendJson(response, 200, { thresholds });
      }
      if (path === '/api/ac/reset-protection') {
        return sendJson(response, 200, acSimulator.resetProtection());
      }
      if (path === '/api/ac/reset') {
        realSMSOptIn = false;
        confirmation = '';
        return sendJson(response, 200, acSimulator.reset());
      }
      if (path === '/api/ac/control') {
        let result;
        if (body.action === 'start') result = acSimulator.start();
        else if (body.action === 'pause') result = acSimulator.pause();
        else if (body.action === 'resume') result = acSimulator.resume();
        else if (body.action === 'reset') {
          realSMSOptIn = false;
          confirmation = '';
          result = acSimulator.reset();
        } else if (body.action === 'reset-protection') result = acSimulator.resetProtection();
        else {
          return sendJson(response, 400, {
            error: 'action must be start, pause, resume, reset, or reset-protection'
          });
        }
        return sendJson(response, 200, result);
      }

      if (path === '/api/sim/scenario') {
        if (typeof body.scenario !== 'string') {
          return sendJson(response, 400, { error: 'scenario is required' });
        }
        simulator.applyScenario(body.scenario, body);
        simulator.start();
        return sendJson(response, 200, simulator.status());
      }
      if (path === '/api/sim/reset-protection' || path === '/api/reset') {
        return sendJson(response, 200, simulator.resetProtection());
      }
      if (path === '/api/sim/reset') {
        realSMSOptIn = false;
        confirmation = '';
        simulator.reset();
        return sendJson(response, 200, simulator.status());
      }
      if (path === '/api/sim/control') {
        const action = body.action;
        let result;
        if (action === 'start') result = simulator.start();
        else if (action === 'pause') result = simulator.pause();
        else if (action === 'resume') result = simulator.resume();
        else if (action === 'reset') {
          realSMSOptIn = false;
          confirmation = '';
          result = simulator.reset();
        } else if (action === 'reset-protection') result = simulator.resetProtection();
        else {
          return sendJson(response, 400, {
            error: 'action must be start, pause, resume, reset, or reset-protection'
          });
        }
        return sendJson(response, 200, result);
      }
      if (path === '/api/arm') return sendJson(response, 200, simulator.start());
      if (path === '/api/disarm') return sendJson(response, 200, simulator.pause());
      return sendJson(response, 404, { error: 'Not found' });
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  });

  const timer = setInterval(() => {
    simulator.step({ realSMS: realSMSOptIn, confirmation }).catch(() => {});
  }, tickMs);
  timer.unref();
  const acTimer = setInterval(() => {
    acSimulator.step({ realSMS: realSMSOptIn, confirmation }).catch((error) => {
      console.error('AC simulation tick failed:', error);
    });
  }, acTickMs);
  acTimer.unref();
  server.on('close', () => {
    clearInterval(timer);
    clearInterval(acTimer);
  });
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const smsService = new SmsService();
  const simulator = new EmbedNovaSimulator({
    smsService,
    tickMs: Number(process.env.SIM_TICK_MS) || 1000
  });
  const acSimulator = new ACDistributionSimulator({
    smsService,
    tickMs: Number(process.env.AC_SIM_TICK_MS) || 100,
  });
  const port = Number(process.env.PORT || process.env.SIMULATION_PORT) || 3001;
  const server = createServer({
    simulator,
    acSimulator,
    smsService,
    tickMs: simulator.tickMs,
    acTickMs: acSimulator.tickMs,
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`EmbedNova simulation API listening at http://127.0.0.1:${port}`);
  });
}
