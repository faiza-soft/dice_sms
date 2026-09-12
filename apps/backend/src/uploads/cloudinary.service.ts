import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';

/**
 * Thin wrapper around the Cloudinary SDK — the only place in the backend
 * that touches it, same reasoning as ProviderAdapter/PaymentGateway (one
 * seam so the storage provider could be swapped without touching callers).
 * Unlike MailService's "log instead of send" fallback, there's no honest
 * degraded mode for a file upload — with no credentials configured this
 * throws a clear error instead of pretending to store the image.
 */
@Injectable()
export class CloudinaryService {
  private configured = false;

  private ensureConfigured() {
    if (this.configured) return;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Photo uploads are not configured on this server (missing CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET).',
      );
    }
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });
    this.configured = true;
  }

  /** Uploads a raw image buffer and returns its Cloudinary secure_url. */
  async uploadImage(buffer: Buffer, folder: string): Promise<string> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: 'image', overwrite: true },
        (error, result) => {
          if (error || !result) {
            reject(
              new InternalServerErrorException(
                error?.message ?? 'Image upload failed.',
              ),
            );
            return;
          }
          resolve(result.secure_url);
        },
      );
      stream.end(buffer);
    });
  }
}
