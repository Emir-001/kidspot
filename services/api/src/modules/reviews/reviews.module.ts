import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import {
  MyReviewsController,
  ReviewPhotosController,
  ReviewsController,
  VenueReviewsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [UsersModule],
  controllers: [VenueReviewsController, ReviewsController, ReviewPhotosController, MyReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
