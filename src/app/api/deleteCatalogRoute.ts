import { NextResponse } from 'next/server';
import { deleteCatalogEntry, type CatalogKind } from '@/persistence/common/deleteCatalogEntry';

export function deleteCatalogRoute(kind: CatalogKind)
{
  return async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    if (!id) return NextResponse.json({ message: 'Brak identyfikatora wpisu.' }, { status: 400 });
    try {
      const result = await deleteCatalogEntry(kind, id);
      if (result === 'in-use') return NextResponse.json({
        message: 'Nie można usunąć wpisu. Najpierw sprawdź jego powiązania z kartami postaci.',
      }, { status: 409 });
      if (result === 'missing') return NextResponse.json({ code: 'CATALOG_ENTRY_MISSING', message: 'Nie znaleziono wpisu.' }, { status: 404 });
      return new NextResponse(null, { status: 204 });
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      if (code === 'P2034' || code === 'P2025')
        return NextResponse.json({ message: 'Dane zmieniły się. Odśwież katalog.' }, { status: 409 });
      return NextResponse.json({ message: 'Nie udało się usunąć wpisu.' }, { status: 500 });
    }
  };
}
