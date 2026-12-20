import { useForm, UseFormReturn, UseFormProps, FieldValues, DefaultValues } from "react-hook-form";
import { typedZodResolver } from "@/common/global/validation";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import type { CharacterTabs } from "@/common/tabsUtils";
import { characterEditFormIds, characterSaveKey } from "@/application/characters/edit/editFormConstants";
import { ZodType } from "zod";
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { getStoredApiKey } from '@/lib/apiKeyStorage';
import { refreshEditorLookups } from '../refreshEditorLookups';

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
    async (data: TFormData) => {
      const apiKey = getStoredApiKey();
      const refresh = () => refreshEditorLookups(queryClient, input.characterId, input.tab, apiKey);
      try {
        await input.updateFn(input.characterId, data);
      } catch (error) {
        // A lost response or a key switch can hide an already committed write.
        if (apiKey !== getStoredApiKey() || (isAxiosError(error) && !error.response)) refresh();
        throw error;
      }
      refresh();
    },
    {
      mutationKey,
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
