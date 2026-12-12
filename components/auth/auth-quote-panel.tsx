type AuthTestimonial = {
  quote: string
  name: string
  role: string
}

export function AuthQuotePanel({ testimonial }: { testimonial: AuthTestimonial }) {
  return (
    <aside className="auth-quote-panel relative hidden flex-col justify-center bg-white px-16 py-20 lg:flex">
      <figure className="mx-auto max-w-xl">
        <span aria-hidden="true" className="block text-7xl font-semibold leading-none text-primary">
          &ldquo;
        </span>
        <blockquote className="mt-4 text-balance text-3xl font-medium leading-tight tracking-tight text-brand-ink">
          {testimonial.quote}
        </blockquote>
        <figcaption className="mt-8 flex flex-col gap-1 text-sm">
          <span className="font-semibold text-brand-ink">{testimonial.name}</span>
          <span className="text-brand-ink/70">{testimonial.role}</span>
        </figcaption>
      </figure>
    </aside>
  )
}
