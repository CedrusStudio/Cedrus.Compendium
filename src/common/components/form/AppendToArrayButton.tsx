"use client";

import { addIcon } from "@/common/icons";
import { Button, ButtonVariants } from "@/ui/button";
import { ArrayPath, FieldArray, FieldValues, UseFieldArrayAppend } from "react-hook-form";

type AppendToArrayButtonProps<TType extends FieldValues, TName extends ArrayPath<TType>> =
{
  isPending: boolean;
  toAdd: FieldArray<TType, TName> | (() => FieldArray<TType, TName>);
  variant?: ButtonVariants;
  label?: string;
  append: UseFieldArrayAppend<TType, TName>;
}

export default function AppendToArrayButton<TType extends FieldValues, TName extends ArrayPath<TType>>({ isPending, toAdd, variant = "outline", append, label }: AppendToArrayButtonProps<TType, TName>)
{
  return (
    <Button 
      variant={variant} 
      size="icon" 
      disabled={isPending} 
      type="button"
      aria-label={label}
      onClick={() => append
      (
        typeof toAdd === "function"
          ? (toAdd as () => FieldArray<TType, TName>)()
          : toAdd
      )}
    >
      {addIcon("h-[1.2rem] w-[1.2rem]")}
    </Button>
  );
};