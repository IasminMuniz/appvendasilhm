import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function RecordOptions({ onEdit, onDelete, disabled = false }: {
  onEdit: () => void;
  onDelete?: () => void;
  disabled?: boolean;
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm" disabled={disabled}>Opções<ChevronDown className="ml-2 h-4 w-4" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem onSelect={onEdit}><Pencil className="mr-2 h-4 w-4" />Editar</DropdownMenuItem>
      {onDelete && <DropdownMenuItem className="text-destructive" onSelect={onDelete}><Trash2 className="mr-2 h-4 w-4" />Excluir</DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}