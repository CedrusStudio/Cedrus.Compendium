"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/alert-dialog";
import { Button } from '@/ui/button';
import { displayedText } from "@/common/translations";
import { deleteIcon } from "@/common/icons";
import { cn } from "@/lib/utils";

type DeleteButtonProps =
{
    id: string;
    className?: string;
    isPending: boolean;
    deleteAction: (id: string) => void;
}

export default function DeleteButton({ id, isPending, deleteAction, className }: DeleteButtonProps)
{
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button 
                    variant="destructive" 
                    size='icon' 
                    className={cn("my-4 hover:text-red-950", className)}
                    aria-label={displayedText.delete}
                    disabled={isPending}
                >
                    {deleteIcon}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{displayedText.deleteConfirmation}</AlertDialogTitle>
                    <AlertDialogDescription>{displayedText.deleteConfirmationDescription}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                <AlertDialogCancel className="capitalize">{displayedText.cancel}</AlertDialogCancel>
                <AlertDialogAction disabled={isPending} onClick={() => deleteAction(id) }>
                    {isPending ? displayedText.deleting : displayedText.delete}
                </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}