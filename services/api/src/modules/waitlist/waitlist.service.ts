import { ConflictException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { JoinWaitlistDto } from './dto/join-waitlist.dto';

interface WaitlistRow {
  email: string;
  city: string | null;
  locale: string | null;
  created_at: Date;
}

@Injectable()
export class WaitlistService {
  constructor(private readonly db: DatabaseService) {}

  async join(dto: JoinWaitlistDto) {
    try {
      const { rows } = await this.db.query<WaitlistRow>(
        `INSERT INTO waitlist (email, city, locale, consent)
         VALUES ($1, $2, $3, $4)
         RETURNING email, city, locale, created_at`,
        [dto.email, dto.city || null, dto.locale ?? null, dto.consent],
      );
      const row = rows[0];
      return {
        email: row.email,
        city: row.city,
        locale: row.locale,
        createdAt: row.created_at,
      };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('This email is already on the waitlist.');
      }
      throw error;
    }
  }
}
