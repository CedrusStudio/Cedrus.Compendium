import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getValidatedApiKey } from '@/lib/apiKeyValidation';
import { idSchema } from '@/persistence/schemas/entitySchema';
import { characterPowerCommandSchema } from '@/persistence/schemas/characters/characterMembershipSchema';
import { CharacterMembershipError } from '@/persistence/characters/characterMembershipErrors';
import { changeCharacterPower } from '@/persistence/characters/characterPowerRepository';

const paramsSchema = z.strictObject({
  id: z.string().trim().min(1).max(200), powerId: z.string().trim().min(1).max(200),
});

export async function PUT(request: Request, context: { params: Promise<{ id: string; powerId: string }> }) {
  const apiKey = getValidatedApiKey(request);
  if (typeof apiKey !== 'string') return apiKey;
  const params = paramsSchema.safeParse(await context.params);
  const payload = characterPowerCommandSchema.safeParse(await request.json().catch(() => null));
  if (!params.success || !payload.success || (
    payload.data.action === 'create' && !idSchema.shape.id.safeParse(params.data.powerId).success
  )) {
    return NextResponse.json({ message: 'Nieprawidłowe dane instancji mocy.' }, { status: 400 });
  }
  try {
    return NextResponse.json(await changeCharacterPower(params.data.id, params.data.powerId, payload.data, apiKey));
  } catch (error) {
    if (error instanceof CharacterMembershipError) return NextResponse.json({ message: error.message }, { status: error.status });
    console.error('Error updating character power:', error);
    return NextResponse.json({ message: 'Server error' }, { status: 500 });
  }
}
