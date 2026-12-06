/** Route helpers for the hosted competitions API. Server only. */
import { NextResponse } from 'next/server';

export const PRIVATE = { 'Cache-Control': 'private, no-store' };

export function send(result) {
  return NextResponse.json(result.body, { status: result.status || 200, headers: PRIVATE });
}

export async function readJson(request) {
  return request.json().catch(() => ({}));
}
