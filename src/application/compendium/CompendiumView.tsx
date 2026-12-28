export default function CompendiumView({ children, characterActions }: React.PropsWithChildren<{ characterActions?: React.ReactNode }>)
{
  if (characterActions) return (
    <div data-slot="compendium-card" className="@container min-w-0 rounded-md border">
      <div className="flex min-w-0 flex-col gap-2 p-2 text-center wrap-anywhere *:min-w-0 *:max-w-full sm:text-left @2xl:flex-row @2xl:flex-wrap @2xl:items-center @2xl:*:w-auto @2xl:[&>:first-child]:flex-[1_1_18rem] @2xl:[&>[data-slot=compendium-card-actions]]:ml-auto">
        {children}
      </div>
      <div className="mx-2 border-t empty:hidden">{characterActions}</div>
    </div>
  );
  return (
    <div className="flex flex-col sm:flex-row sm:items-center border rounded-md p-2 sm:gap-2 text-center sm:text-left">
      {children}
    </div>
  );
};
