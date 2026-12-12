"use client";

import { useId, useState } from "react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  options: readonly (readonly string[])[];
  id?: string; label?: string; name?: string; form?: string; className?: string;
  defaultValue?: string; value?: string; disabled?: boolean; onValueChange?: (value: string) => void;
};

// Radix reserves an empty value for clearing. Use option indices internally so
// “All” and arbitrary imported labels still serialize exactly, including sheets.
export function ChoiceSelect({ options, id, label, name, form, className, defaultValue, value, disabled, onValueChange }: Props) {
  const generatedId = useId();
  const [local, setLocal] = useState(defaultValue ?? "");
  const selected = value ?? local;
  const index = options.findIndex(([key]) => key === selected);
  return <>
    {name && <input type="hidden" disabled={disabled} form={form} name={name} value={selected} />}
    <Select disabled={disabled} value={index < 0 ? "" : String(index)} onValueChange={(next) => {
      const entry = options[Number(next)];
      if (!entry) return;
      setLocal(entry[0]);
      onValueChange?.(entry[0]);
    }}>
      <SelectTrigger id={id ?? generatedId} aria-label={label} className={className}>
        <SelectValue placeholder={selected || label} />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectGroup>{options.map(([key, text], i) =>
          <SelectItem key={key} value={String(i)}>{text}</SelectItem>)}</SelectGroup>
      </SelectContent>
    </Select>
  </>;
}
