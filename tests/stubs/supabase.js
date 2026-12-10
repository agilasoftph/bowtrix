export const supabase = {
  from() {
    return this;
  },
  select() {
    return this;
  },
  insert() {
    return this;
  },
  update() {
    return this;
  },
  delete() {
    return this;
  },
  eq() {
    return this;
  },
  in() {
    return this;
  },
  order() {
    return this;
  },
  limit() {
    return this;
  },
  maybeSingle() {
    return Promise.resolve({ data: null, error: null });
  },
};
