"use client";

import NavbarBreadcrumb from "@/common/components/navbars/NavbarBreadcrumb";
import NavbarDefaultButton from "@/common/components/navbars/NavbarDefaultButton";
import { usePathname } from "next/navigation";
import { ApiKeySettings } from "@/common/components/ApiKeySettings";
import { CompendiumCharacterSelector } from './character-scope/CompendiumCharacterSelector';

export default function CompendiumNavbar()
{
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap items-center justify-between py-4 px-3 sm:px-10 gap-3">

      <div className="hidden md:block">
        <NavbarBreadcrumb pathname={pathname} />
      </div>

      <div className="flex-1" />
      <CompendiumCharacterSelector />
      
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        <ApiKeySettings />
        <NavbarDefaultButton />
      </div>
      
    </nav>
  );
};
