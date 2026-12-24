interface Props {
  label: string
  onClick: () => void
}

/** Loads something again that could not be shown. Sits inside a line of small text. */
export default function RetryLink({ label, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer text-enunas-purple underline underline-offset-2 transition-colors duration-200 hover:text-enunas-purple-light hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
    >
      {label}
    </button>
  )
}
