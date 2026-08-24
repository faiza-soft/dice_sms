import 'dotenv/config';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 4001),
  coreApiUrl: required('CORE_API_URL', 'http://backend:3000'),
  jwtSecret: required('JWT_SECRET', 'dev-secret-change-me'),
  rabbitmqUrl: required('RABBITMQ_URL', 'amqp://guest:guest@rabbitmq:5672'),
  minAppVersion: process.env.MIN_APP_VERSION ?? '1.0.0',
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID ?? '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? '',
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  },
};
