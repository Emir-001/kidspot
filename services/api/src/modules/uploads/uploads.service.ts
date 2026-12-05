import { BadGatewayException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { Venue } from '../../database/entities';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { UsersService } from '../users/users.service';
import type { ReviewPhotoUploadDto } from './dto/review-photo-upload.dto';
import {
  REVIEW_PHOTO_BUCKET,
  REVIEW_PHOTO_MAX_BYTES,
  reviewPhotoPath,
  reviewPhotoPublicUrl,
} from './review-photo-url';

/** Supabase signed upload URLs are valid for 2 hours (not configurable). */
const SIGNED_UPLOAD_TTL_SECONDS = 2 * 60 * 60;

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(
    @InjectRepository(Venue) private readonly venues: Repository<Venue>,
    private readonly usersService: UsersService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  /**
   * Mints a one-time signed upload URL for a review photo. The client PUTs the
   * file to `signedUrl` (Content-Type = `contentType`); the bucket enforces the
   * 5 MB limit and the JPEG/PNG/WebP allow-list. `publicUrl` is what goes into
   * the review's `photos[]`.
   */
  async createReviewPhotoTicket(user: AuthenticatedUser, dto: ReviewPhotoUploadDto) {
    await this.usersService.requireOnboarded(user);

    const venueIsPublic = await this.venues.existsBy({ id: dto.venueId, status: 'published' });
    if (!venueIsPublic) {
      throw new NotFoundException('Venue not found.');
    }

    const client = this.supabaseAdmin.getClient();
    const path = reviewPhotoPath(user.id, dto.venueId, dto.contentType);
    const { data, error } = await client.storage
      .from(REVIEW_PHOTO_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !data) {
      this.logger.error(`createSignedUploadUrl failed for ${path}: ${error?.message}`);
      throw new BadGatewayException({
        message: 'Could not create an upload URL. Try again later.',
        error: 'Bad Gateway',
        code: 'storage_unavailable',
      });
    }

    return {
      bucket: REVIEW_PHOTO_BUCKET,
      path: data.path,
      signedUrl: data.signedUrl,
      token: data.token,
      publicUrl: reviewPhotoPublicUrl(process.env.SUPABASE_URL ?? '', data.path),
      contentType: dto.contentType,
      maxBytes: REVIEW_PHOTO_MAX_BYTES,
      expiresInSeconds: SIGNED_UPLOAD_TTL_SECONDS,
    };
  }
}
