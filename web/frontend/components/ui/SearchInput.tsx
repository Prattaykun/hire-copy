import React, { useState, useEffect } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/Input'; // Fixing import path

interface SearchInputProps {
  onSearch: (query: string) => void;
  placeholder?: string;
  className?: string;
}

export function SearchInput({ onSearch, placeholder = "Search...", className }: SearchInputProps) {
  const [value, setValue] = useState('');
  const [debouncedValue, setDebouncedValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    setIsTyping(true);
    const handler = setTimeout(() => {
      setDebouncedValue(value);
      setIsTyping(false);
    }, 1000);

    return () => {
      clearTimeout(handler);
    };
  }, [value]);

  useEffect(() => {
    // Only search if debounced value changes, and handle initial empty state effectively
    if (debouncedValue !== undefined) {
        onSearch(debouncedValue);
    }
  }, [debouncedValue, onSearch]);

  return (
    <div className={cn("relative w-full max-w-sm", className)}>
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        {isTyping && value !== debouncedValue ? (
            <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />
        ) : (
            <Search className="h-4 w-4 text-gray-400" />
        )}
      </div>
      <Input
        type="text"
        placeholder={placeholder}
        className="pl-10 pr-4"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  );
}
