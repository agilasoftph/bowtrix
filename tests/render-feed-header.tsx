import { renderToStaticMarkup } from 'react-dom/server';
import PostCard from '../src/components/feed/PostCard';
import type { Post } from '../src/lib/database.types';

const shopperAuthor = {
  id: '22222222-2222-2222-2222-222222222222',
  username: 'mallory',
  full_name: 'Mallory',
  avatar_url: 'https://cdn.example/mallory.png',
  bio: '',
  location: '',
  skill_level: 'beginner' as const,
  discipline: 'recurve' as const,
  website: '',
  instagram: '',
  user_role: 'member' as const,
  created_at: '2026-05-07T00:00:00.000Z',
  updated_at: '2026-05-07T00:00:00.000Z',
};

function venuePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 'c6f0fae1-8dc1-4b62-b28d-173c249b020c',
    author_id: shopperAuthor.id,
    content: '50% off all bows this weekend',
    image_url: '',
    post_type: 'event',
    score_value: null,
    range_id: null,
    club_id: null,
    venue_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    venue_type: 'store',
    venue_name: 'Northwind Archery',
    venue_image_url: 'https://cdn.example/northwind.png',
    reaction_count: 0,
    comment_count: 0,
    created_at: '2026-05-07T12:00:00.000Z',
    updated_at: '2026-05-07T12:00:00.000Z',
    author: shopperAuthor,
    ...overrides,
  };
}

export function renderFeedHeader(overrides: Partial<Post> = {}) {
  return renderToStaticMarkup(
    <PostCard post={venuePost(overrides)} onUpdate={() => {}} />
  );
}
