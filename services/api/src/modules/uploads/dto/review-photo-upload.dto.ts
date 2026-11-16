import { IsIn, IsUUID } from 'class-validator';
import { REVIEW_PHOTO_CONTENT_TYPES, type ReviewPhotoContentType } from '../review-photo-url';

/** `POST /uploads/review-photo` body (shared-types `ReviewPhotoUploadInput`). */
export class ReviewPhotoUploadDto {
  @IsUUID()
  venueId!: string;

  @IsIn(Object.keys(REVIEW_PHOTO_CONTENT_TYPES))
  contentType!: ReviewPhotoContentType;
}
