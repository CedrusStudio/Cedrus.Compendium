import { displayedText } from "@/common/translations";
import { isAxiosError } from 'axios';
import { toast } from "sonner"

function onError(error: Error, position?: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right") 
{
    const status = isAxiosError(error) ? error.response?.status : undefined;
    const review = isAxiosError(error) && (status === 409 || !error.response)
        && /^\/characters\/[^/]+\/(equipment|combat|details)$/.test(error.config?.url ?? '');
    toast(displayedText.error, {
        description: (
            <div className="mt-2 min-w-0 max-w-full rounded-md bg-secondary p-3 text-primary [overflow-wrap:anywhere]">
                <p>{review && status === 409 && isAxiosError(error) && !error.response?.data?.message
                    ? displayedText.compendium_changed_elsewhere : error.message}</p>
                {review && <a className="mt-2 block underline" href={window.location.href} target="_blank" rel="noopener noreferrer">
                    {displayedText.compendium_review_changes}
                </a>}
            </div>
        ),
        position
    });
};

function onSuccess(sideEffect: () => void, position?: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right")
{
    toast(displayedText.success, {
        description: (
            <p className="mt-2 max-w-full rounded-md bg-secondary p-4 text-primary">
                {displayedText.updatedSuccessfully}
            </p>
        ),
        position
    });

    sideEffect();
}

export { onError, onSuccess };