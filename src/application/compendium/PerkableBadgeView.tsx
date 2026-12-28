export default function PerkableBadgeView({ children }: React.PropsWithChildren)
{
  return (
    <div data-slot="compendium-card-actions" className="flex flex-row place-items-center place-content-center gap-2 in-[[data-slot=compendium-card]]:flex-wrap">
      {children}
    </div>
  );
};
