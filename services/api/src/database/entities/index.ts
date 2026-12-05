import { ConsentRecord } from './consent-record.entity';
import { DeletionRequest } from './deletion-request.entity';
import { ModerationAction } from './moderation-action.entity';
import { Report } from './report.entity';
import { ReviewHelpful } from './review-helpful.entity';
import { ReviewPhoto } from './review-photo.entity';
import { Review } from './review.entity';
import { User } from './user.entity';
import { VenueHours } from './venue-hours.entity';
import { VenuePhoto } from './venue-photo.entity';
import { Venue } from './venue.entity';
import { WaitlistEntry } from './waitlist-entry.entity';

export {
  ConsentRecord,
  DeletionRequest,
  ModerationAction,
  Report,
  Review,
  ReviewHelpful,
  ReviewPhoto,
  User,
  Venue,
  VenueHours,
  VenuePhoto,
  WaitlistEntry,
};

/** Every table of the schema (migrations 002-013), one entity each. */
export const ENTITIES = [
  User,
  ConsentRecord,
  DeletionRequest,
  Venue,
  VenueHours,
  VenuePhoto,
  Review,
  ReviewHelpful,
  ReviewPhoto,
  Report,
  WaitlistEntry,
  ModerationAction,
];
