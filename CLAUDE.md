# CLAUDE.md

## Project Philosophy

This project should prioritize:

* Simplicity
* Maintainability
* Security
* DRY principles
* Clear architecture
* Incremental improvements over rewrites

Avoid overengineering.

---

# Code Standards

## General Rules

* Write clean, production-quality code.
* Prefer readability over cleverness.
* Avoid duplicated logic.
* Refactor repeated patterns into reusable utilities/services/components.
* Keep functions small and focused.
* Use clear naming conventions.
* Add comments only when necessary.

---

# Security Rules

Security is a priority.

## Never:

* Hardcode secrets, API keys, passwords, or tokens.
* Expose sensitive backend data to the frontend.
* Trust client-side input.
* Return internal errors directly to users.
* Store plaintext passwords.

## Always:

* Validate and sanitize inputs.
* Use environment variables for secrets.
* Hash passwords using bcrypt or equivalent.
* Scope database queries to the authenticated user.
* Add proper authorization checks.
* Use parameterized queries/ORM protections.
* Handle auth securely with JWT/session validation.
* Add reasonable error handling and logging.

---

# Backend Architecture

## Preferred Structure

* routes/controllers
* services/business logic
* database/models
* utilities/helpers

Business logic should not live directly inside route handlers.

Avoid massive files.

---

# Frontend Architecture

* Keep components modular and reusable.
* Separate UI from business logic when possible.
* Avoid deeply nested components.
* Centralize API calls.
* Centralize auth state.

---

# Database Rules

* Use proper relationships and foreign keys.
* Avoid duplicated data where possible.
* Design for multi-user ownership.
* Never assume a single-user environment.
* All user-owned resources must include ownership validation.

---

# API Rules

* Keep API responses consistent.
* Use proper HTTP status codes.
* Add validation for all request bodies.
* Return user-friendly errors.

---

# Refactoring Expectations

When modifying existing code:

* Improve nearby code if necessary.
* Remove dead code when safe.
* Reduce duplication.
* Do not introduce breaking changes unnecessarily.
* Preserve existing functionality unless explicitly changing it.

---

# Performance Expectations

* Avoid unnecessary database queries.
* Prevent N+1 query patterns.
* Reuse existing logic where possible.
* Optimize only where meaningful.

---

# Before Implementing Features

First:

1. Understand the existing architecture.
2. Identify technical debt or unsafe patterns.
3. Propose the cleanest integration approach.
4. Then implement incrementally.

---

# Output Expectations

When generating code:

* Explain major architectural decisions briefly.
* Mention tradeoffs if relevant.
* Keep implementations practical and MVP-friendly.
* Prefer complete implementations over pseudocode.
