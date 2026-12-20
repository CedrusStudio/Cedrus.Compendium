import { useForm, UseFormReturn, UseFormProps, FieldValues, DefaultValues } from "react-hook-form";
import { typedZodResolver } from "@/common/global/validation";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import type { CharacterTabs } from "@/common/tabsUtils";
import { characterEditFormIds, characterSaveKey, createCharacterCacheKeys } from "@/application/characters/edit/editFormConstants";
import { ZodType } from "zod";
import { useQueryClient } from '@tanstack/react-query';

type UseCharacterFormParams<TFormData extends FieldValues> = 
{
  characterId: string;
  schema: ZodType<TFormData>;
  defaultValues: DefaultValues<TFormData>;
  updateFn: (id: string, data: TFormData) => Promise<void>;
  tab: CharacterTabs;
  formMode?: UseFormProps<TFormData>["mode"];
  toastPosition?: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
};

type UseCharacterFormReturn<TFormData extends FieldValues> = 
{
  form: UseFormReturn<TFormData>;
  handleSubmit: (data: TFormData) => void;
  isPending: boolean;
  isSuccess: boolean;
  formId: string;
};

export function useCharacterForm<TFormData extends FieldValues>(input : UseCharacterFormParams<TFormData>)
  : UseCharacterFormReturn<TFormData> 
{
  const form = useForm<TFormData>
  ({
    resolver: typedZodResolver(input.schema),
    defaultValues: input.defaultValues,
    mode: input.formMode || "onBlur",
  });

  const queryClient = useQueryClient();
  const mutationKey = characterSaveKey(input.characterId, input.tab);
  const { handleSubmit: submit, isPending, isSuccess } = useFormMutation
  (
    async (data: TFormData) => await input.updateFn(input.characterId, data),
    {
      mutationKey,
      invalidateOnSuccess: createCharacterCacheKeys(input.characterId),
      toastPosition: input.toastPosition,
    }
  );

  const handleSubmit = (values: TFormData) => {
    // The disabled button may render after a second submit reaches this handler.
    if (queryClient.isMutating({ mutationKey, exact: true }) === 0) submit(values);
  };

  return {
    form,
    handleSubmit,
    isPending,
    isSuccess,
    formId: characterEditFormIds[input.tab],
  };
}
