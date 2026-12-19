import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { CitiesController } from './cities.controller';
import { MyVenuesController, VenuesController } from './venues.controller';
import { VenuesService } from './venues.service';

@Module({
  imports: [UsersModule],
  controllers: [VenuesController, CitiesController, MyVenuesController],
  providers: [VenuesService],
  exports: [VenuesService],
})
export class VenuesModule {}
