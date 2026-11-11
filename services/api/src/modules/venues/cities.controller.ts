import { Controller, Get } from '@nestjs/common';
import { VenuesService } from './venues.service';

/** Cities are derived from published venues, so they live in the venues module. */
@Controller('cities')
export class CitiesController {
  constructor(private readonly venuesService: VenuesService) {}

  @Get()
  list() {
    return this.venuesService.listCities();
  }
}
