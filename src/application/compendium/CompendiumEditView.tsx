export default function CompendiumEditView({ children }: React.PropsWithChildren)
{
  return (
    <div data-slot="compendium-card-actions" className="flex flex-row place-items-center place-content-center gap-2">
      {children}
    </div>
  );
};
