import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WaitlistEntry } from '../../database/entities';
import type { JoinWaitlistDto } from './dto/join-waitlist.dto';

@Injectable()
export class WaitlistService {
  constructor(@InjectRepository(WaitlistEntry) private readonly waitlist: Repository<WaitlistEntry>) {}

  async join(dto: JoinWaitlistDto) {
    try {
      const result = await this.waitlist
        .createQueryBuilder()
        .insert()
        .into(WaitlistEntry)
        .values({
          email: dto.email,
          city: dto.city || null,
          locale: dto.locale ?? null,
          consent: dto.consent,
        })
        .returning(['email', 'city', 'locale', 'created_at'])
        .execute();
      const row = (
        result.raw as Array<{ email: string; city: string | null; locale: string | null; created_at: Date }>
      )[0];
      return {
        email: row.email,
        city: row.city,
        locale: row.locale,
        createdAt: row.created_at,
      };
    } catch (error) {
      // waitlist_email_key (citext): the same address in any letter case is a duplicate.
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This email is already on the waitlist.');
      }
      throw error;
    }
  }
}
