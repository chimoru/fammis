import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase.ts'

/** Error from an Edge Function: { error: "<code>", …extra } in the response body. */
export class FunctionError extends Error {
  readonly code: string
  readonly data: Record<string, unknown>
  constructor(code: string, data: Record<string, unknown> = {}) {
    super(code)
    this.code = code
    this.data = data
  }
}

/** Calls an Edge Function and turns error responses into FunctionError. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null)
      throw new FunctionError(payload?.error ?? 'unknown', payload ?? {})
    }
    throw new FunctionError('network')
  }
  return data as T
}
