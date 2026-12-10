interface GiftMarkProps {
  className?: string
}

export default function GiftMark({ className = 'h-10 w-10' }: GiftMarkProps) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M9 21h30v22H9z" fill="#1f2937" />
      <path d="M7 16h34v8H7z" fill="#059669" />
      <path d="M21 16h6v27h-6z" fill="#059669" />
      <path d="M24 16c-8 0-12-3-12-7 0-3 2-5 5-5 5 0 7 7 7 12Z" stroke="#059669" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 16c8 0 12-3 12-7 0-3-2-5-5-5-5 0-7 7-7 12Z" stroke="#1f2937" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}
