const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai_attendance_db',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'dev_only_ai_dept_attendance_jwt_secret_change_in_prod'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  jwtCookieName: process.env.JWT_COOKIE_NAME || 'ai_att_token',
  corsOrigin:
    process.env.CORS_ORIGIN ||
    process.env.RENDER_EXTERNAL_URL ||
    'http://localhost:5000',
  renderExternalUrl: process.env.RENDER_EXTERNAL_URL || '',
  keepAliveUrl: process.env.KEEP_ALIVE_URL || '',
  loginRateLimitWindowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || '900000', 10),
  loginRateLimitMax: parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '20', 10),
  allowDevResubmission:
    (process.env.NODE_ENV || 'development') !== 'production' &&
    process.env.ALLOW_DEV_RESUBMISSION === 'true',
  defaultStudentPassword: process.env.DEFAULT_STUDENT_PASSWORD || ['pec', '123'].join('@'),
};

if (env.nodeEnv === 'production' && !env.jwtSecret) {
  throw new Error('FATAL: JWT_SECRET must be set in production environment');
}

module.exports = env;
