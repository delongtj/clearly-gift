import Image from 'next/image'

interface LogoLoaderProps {
  label?: string
  className?: string
  size?: number
}

export default function LogoLoader({
  label = 'Loading',
  className = '',
  size = 64,
}: LogoLoaderProps) {
  return (
    <div role="status" aria-label={label} className={`flex items-center justify-center ${className}`}>
      <Image
        src="/clearly-gift-logo.png"
        alt=""
        width={size}
        height={size}
        priority
        className="animate-spin"
        style={{ animationDuration: '1.8s' }}
      />
      <span className="sr-only">{label}</span>
    </div>
  )
}
