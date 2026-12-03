"use client";

const pillClass =
    "cursor-pointer rounded-lg border border-admin-line px-3 py-2 text-sm text-admin-muted transition-colors duration-150 " +
    "has-checked:border-dourado has-checked:text-admin-text has-focus-visible:outline-2 has-focus-visible:outline-dourado";

// Escolha única em pílulas: são radios de verdade (teclado e leitor de tela), só com outra aparência.
export function ChoicePills<T extends string>({
    legend,
    name,
    options,
    value,
    onChange,
    error,
}: {
    legend: string;
    name: string;
    options: readonly { value: T; label: string }[];
    value: T | null;
    onChange: (value: T) => void;
    error?: string;
}) {
    return (
        <fieldset>
            <legend className="mb-1.5 text-sm">{legend}</legend>
            <div className="flex flex-wrap gap-2">
                {options.map((option) => (
                    <label key={option.value} className={pillClass}>
                        <input
                            type="radio"
                            name={name}
                            checked={value === option.value}
                            onChange={() => onChange(option.value)}
                            className="sr-only"
                        />
                        {option.label}
                    </label>
                ))}
            </div>
            {error && (
                <p role="alert" className="mt-1.5 text-sm text-red-300">
                    {error}
                </p>
            )}
        </fieldset>
    );
}
