import { NextResponse } from 'next/server';
import { getValidatedApiKey } from '@/lib/apiKeyValidation';
import { setCharacterRace } from '@/persistence/characters/characterRaceRepository';
import { CharacterMembershipError } from '@/persistence/characters/characterMembershipErrors';
import { characterRaceSchema } from '@/persistence/schemas/characters/characterMembershipSchema';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const apiKey = getValidatedApiKey(request);
  if (typeof apiKey !== 'string') return apiKey;
  const { id } = await context.params;
  const payload = characterRaceSchema.safeParse(await request.json().catch(() => null));
  if (!id || !payload.success) {
    return NextResponse.json({ message: 'Nieprawidłowe dane przypisania rasy.' }, { status: 400 });
  }
  try {
    const { raceId, expectedRaceId } = payload.data;
    return NextResponse.json(await setCharacterRace(id, raceId, expectedRaceId, apiKey));
  } catch (error) {
    if (error instanceof CharacterMembershipError) return NextResponse.json({ message: error.message }, { status: error.status });
    console.error('Error updating character race:', error);
    return NextResponse.json({ message: 'Server error' }, { status: 500 });
  }
}
