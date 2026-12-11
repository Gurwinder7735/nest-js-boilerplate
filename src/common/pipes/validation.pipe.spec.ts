import { BadRequestException } from '@nestjs/common';
import { IsEmail, IsString } from 'class-validator';
import { createGlobalValidationPipe, ParseObjectIdPipe } from './validation.pipe';

class SampleDto {
  @IsEmail()
  email!: string;

  @IsString()
  name!: string;
}

describe('Pipes', () => {
  it('ParseObjectIdPipe accepts valid 24-hex ObjectId and rejects invalid strings', () => {
    const pipe = new ParseObjectIdPipe();
    const valid = '507f1f77bcf86cd799439011';
    expect(pipe.transform(valid)).toBe(valid);
    expect(() => pipe.transform('not-an-object-id')).toThrow(BadRequestException);
  });

  it('createGlobalValidationPipe validates DTOs and rejects non-whitelisted properties', async () => {
    const pipe = createGlobalValidationPipe();

    const ok = await pipe.transform(
      { email: 'ada@example.com', name: 'Ada' },
      { type: 'body', metatype: SampleDto },
    );
    expect(ok).toEqual({ email: 'ada@example.com', name: 'Ada' });

    await expect(
      pipe.transform(
        { email: 'ada@example.com', name: 'Ada', extraField: 'reject-me' },
        { type: 'body', metatype: SampleDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      pipe.transform({ email: 'bad', name: 123 }, { type: 'body', metatype: SampleDto }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
