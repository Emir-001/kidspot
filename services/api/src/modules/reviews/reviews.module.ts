import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import {
  MyReviewsController,
  ReviewsController,
  VenueReviewsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [UsersModule],
  controllers: [VenueReviewsController, ReviewsController, MyReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
