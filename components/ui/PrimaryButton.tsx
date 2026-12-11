import { cn } from '@/lib/utils'

// The shop's primary button: purple fill, two thin white lines that draw in on hover.
export default function PrimaryButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'group relative block w-full overflow-hidden bg-enunas-purple text-white text-center py-5 hover:bg-enunas-purple-dark transition-colors duration-300 ease-out-expo disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple',
        className,
      )}
    >
      <span aria-hidden className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
      <span className="relative z-10 font-cormorant font-light text-[18px] tracking-[0.06em]">{children}</span>
      <span aria-hidden className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
    </button>
  )
}
