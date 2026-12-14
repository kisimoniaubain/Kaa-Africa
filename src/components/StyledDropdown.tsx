import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type DropdownOption<Value extends string = string> = {
  label: string
  value: Value
}

export function StyledDropdown<Value extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
  labelClassName = '',
  controlClassName = 'relative mt-1.5',
  compact = false,
  required = false,
}: {
  label: string
  options: DropdownOption<Value>[]
  value: Value
  onChange: (value: Value) => void
  className?: string
  labelClassName?: string
  controlClassName?: string
  compact?: boolean
  required?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = options.findIndex((option) => option.value === value)
  const activeIndex = selectedIndex < 0 ? 0 : selectedIndex
  const selectedOption = options[activeIndex]
  const triggerClassName = compact
    ? 'flex w-full items-center justify-between gap-2 rounded-md text-left text-[#12243F] outline-none focus-visible:ring-2 focus-visible:ring-[#0B3E8C]/20'
    : 'flex min-h-12 w-full items-center justify-between rounded-lg border border-[#D6DEEA] bg-white px-3 py-2.5 text-left text-[#12243F] shadow-sm outline-none transition hover:border-[#B71C1C]/50 focus:border-[#B71C1C] focus:ring-2 focus:ring-[#B71C1C]/15'

  useEffect(() => {
    if (!isOpen) return

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    optionRefs.current[activeIndex]?.focus()
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [activeIndex, isOpen])

  return (
    <div ref={containerRef} className={`text-sm font-normal text-[#475569] ${className}`}>
      <span className={`block ${labelClassName}`}>{label}</span>
      <div className={controlClassName}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`${label}: ${selectedOption.label}`}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-required={required || undefined}
          onClick={() => setIsOpen((open) => !open)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setIsOpen(true)
            }
          }}
          className={triggerClassName}
        >
          <span>{selectedOption.label}</span>
          <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-[#64748B] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
        {isOpen && (
          <div
            role="menu"
            aria-label={label}
            className="absolute left-0 right-0 top-full z-30 mt-2 max-h-60 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl ring-1 ring-black/5"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value
              return (
                <button
                  key={option.value}
                  ref={(element) => { optionRefs.current[index] = element }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    onChange(option.value)
                    setIsOpen(false)
                    triggerRef.current?.focus()
                  }}
                  onKeyDown={(event) => {
                    let nextIndex = index
                    if (event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
                    else if (event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length
                    else if (event.key === 'Home') nextIndex = 0
                    else if (event.key === 'End') nextIndex = options.length - 1
                    else if (event.key === 'Escape') {
                      event.preventDefault()
                      setIsOpen(false)
                      triggerRef.current?.focus()
                      return
                    } else {
                      return
                    }

                    event.preventDefault()
                    optionRefs.current[nextIndex]?.focus()
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-normal transition focus:outline-none focus:ring-2 focus:ring-[#B71C1C]/20 ${
                    isSelected
                      ? 'bg-[#FEF2F2] text-[#B71C1C]'
                      : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#12243F] focus:bg-[#F8FAFC]'
                  }`}
                >
                  {option.label}
                  {isSelected && <Check size={16} aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
