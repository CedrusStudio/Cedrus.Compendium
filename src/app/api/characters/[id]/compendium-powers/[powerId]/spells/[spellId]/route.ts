import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getValidatedApiKey } from '@/lib/apiKeyValidation';
import { characterPowerSpellCommandSchema } from '@/persistence/schemas/characters/characterMembershipSchema';
import { CharacterMembershipError } from '@/persistence/characters/characterMembershipErrors';
import { setCharacterPowerSpell } from '@/persistence/characters/characterPowerSpellRepository';

const idSchema = z.string().trim().min(1).max(200);
const paramsSchema = z.strictObject({ id: idSchema, powerId: idSchema, spellId: idSchema });

export async function PUT(request: Request, context: { params: Promise<{ id: string; powerId: string; spellId: string }> }) {
  const apiKey = getValidatedApiKey(request);
  if (typeof apiKey !== 'string') return apiKey;
  const params = paramsSchema.safeParse(await context.params);
  const payload = characterPowerSpellCommandSchema.safeParse(await request.json().catch(() => null));
  if (!params.success || !payload.success) {
    return NextResponse.json({ message: 'Nieprawidłowe dane przypisania zaklęcia.' }, { status: 400 });
  }
  try {
    const { id, powerId, spellId } = params.data;
    return NextResponse.json(await setCharacterPowerSpell(id, powerId, spellId, payload.data, apiKey));
  } catch (error) {
    if (error instanceof CharacterMembershipError) return NextResponse.json({ message: error.message }, { status: error.status });
    console.error('Error updating character power spell:', error);
    return NextResponse.json({ message: 'Server error' }, { status: 500 });
  }
}
