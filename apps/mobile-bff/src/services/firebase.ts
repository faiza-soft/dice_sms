import admin from 'firebase-admin';
import { config } from '../config';
import { logger } from '../logger';

let app: admin.app.App | null = null;

export function getFirebaseApp(): admin.app.App | null {
  if (app) return app;
  if (
    !config.firebase.projectId ||
    !config.firebase.clientEmail ||
    !config.firebase.privateKey
  ) {
    logger.warn(
      'Firebase credentials not set — push notifications are disabled in this environment',
    );
    return null;
  }
  app = admin.initializeApp({
    credential: admin.credential.cert({
      projectId: config.firebase.projectId,
      clientEmail: config.firebase.clientEmail,
      privateKey: config.firebase.privateKey,
    }),
  });
  return app;
}

export async function sendPush(
  deviceToken: string,
  title: string,
  body: string,
  data?: Record<string, string>,
) {
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) return;
  try {
    await admin.messaging(firebaseApp).send({
      token: deviceToken,
      notification: { title, body },
      data,
    });
  } catch (err) {
    logger.error({ err, deviceToken }, 'failed to send push notification');
  }
}
