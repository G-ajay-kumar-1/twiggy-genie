# REST API

## Authentication

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/auth/otp/request`
- `POST /api/auth/otp/verify`
- `GET /api/users/me`
- `PUT /api/users/me`
- `PUT /api/users/me/preferences`
- `POST /api/eval/token`

Protected endpoints require `Authorization: Bearer <JWT>`.

## Discovery

- `GET /api/restaurants`
- `GET /api/restaurants/search`
- `GET /api/restaurants/:id`
- `GET /api/restaurants/:id/menu`
- `GET /api/restaurants/:id/status`
- `GET /api/dishes`
- `GET /api/dishes/search`
- `GET /api/dishes/:id`
- `GET /api/favourites`
- `POST /api/favourites/:restaurantId`
- `DELETE /api/favourites/:restaurantId`

## Genie chat

- `GET /api/genie/providers`
- `GET /api/genie/conversations`
- `POST /api/genie/conversations`
- `GET /api/genie/conversations/:id`
- `POST /api/genie/chat`

Conversations and messages are private to their authenticated user. Provider API keys stay on the backend.

## Cart and orders

- `POST /api/cart/items`
- `GET /api/cart`
- `PUT /api/cart/items/:id`
- `DELETE /api/cart/items/:id`
- `DELETE /api/cart`
- `POST /api/orders/preview`
- `POST /api/orders`
- `GET /api/orders`
- `GET /api/orders/:id`
- `POST /api/orders/:id/cancel`
- `GET /api/orders/:id/track`
- `GET /api/orders/:id/status`
- `GET /api/orders/:id/events`

## System

- `GET /api/health`
- `GET /api/admin/dashboard`
