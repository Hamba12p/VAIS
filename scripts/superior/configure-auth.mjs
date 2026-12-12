import { management } from './management.mjs';
await management('/config/auth', { method: 'PATCH', body: { disable_signup: true, password_min_length: 12 } });
const config = await management('/config/auth');
if (!config.disable_signup) throw new Error('Hosted signup restriction was not applied.');
if (!config.mfa_totp_enroll_enabled || !config.mfa_totp_verify_enabled) throw new Error('Enable hosted TOTP enrolment and verification before continuing.');
console.log('PASS: hosted public signups disabled and TOTP available.');
