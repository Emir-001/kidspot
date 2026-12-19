import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CreateVenueDto } from './dto/create-venue.dto';
import { ListVenuesDto } from './dto/list-venues.dto';
import { UpdateVenueDto } from './dto/update-venue.dto';
import { VenuesService } from './venues.service';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venuesService: VenuesService) {}

  @Get()
  list(@Query() query: ListVenuesDto) {
    return this.venuesService.list(query);
  }

  /** Public; a bearer token (if sent) lets owners/admins see their pending venues. */
  @Get(':idOrSlug')
  @UseGuards(OptionalJwtAuthGuard)
  getByIdOrSlug(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('idOrSlug') idOrSlug: string,
  ) {
    return this.venuesService.getByIdOrSlug(idOrSlug, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateVenueDto) {
    return this.venuesService.create(user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateVenueDto,
  ) {
    return this.venuesService.update(user, id, dto);
  }
}

/** Lives here (not in UsersController) because UsersModule cannot import VenuesModule. */
@Controller('users/me/venues')
@UseGuards(JwtAuthGuard)
export class MyVenuesController {
  constructor(private readonly venuesService: VenuesService) {}

  /** The caller's venues in every status (draft/pending/published/suspended), max 100. */
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.venuesService.listMine(user);
  }
}
