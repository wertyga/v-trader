import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { type Database, InjectDb } from '../db/drizzle.module.js';
import { type User, type UserRole, users } from '../db/schema.js';
import type { AuthUser, JwtPayload } from './auth.types.js';
import { hashPassword, verifyPassword } from './password.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly jwt: JwtService,
  ) {}

  async register(input: { email: string; password: string; name: string; role: UserRole }) {
    const email = input.email.toLowerCase();
    const existing = await this.db.query.users.findFirst({ where: eq(users.email, email), columns: { id: true } });
    if (existing) throw new ConflictException('An account with this email already exists');
    const [user] = await this.db
      .insert(users)
      .values({ email, name: input.name, role: input.role, passwordHash: await hashPassword(input.password) })
      .returning();
    return this.session(user);
  }

  async login(emailInput: string, password: string) {
    const user = await this.db.query.users.findFirst({ where: eq(users.email, emailInput.toLowerCase()) });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.session(user);
  }

  private async session(user: User) {
    const authUser: AuthUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    const payload: JwtPayload = { sub: user.id, email: user.email, name: user.name, role: user.role };
    return { user: authUser, token: await this.jwt.signAsync(payload) };
  }
}
