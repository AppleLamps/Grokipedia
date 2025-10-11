Your goal is to fix all the issues outlined in the code review, following the best practices for security, error handling, and code quality.

**Instructions:**

1. **Security:**
    * In `backend/server.js`, implement robust input sanitization and validation for the `url` parameter to prevent injection attacks.
    * In `frontend/main.js`, sanitize the HTML output from `marked.parse` to prevent XSS attacks.

2. **Error Handling:**
    * In `frontend/main.js`, improve the error handling in the `standardRequest` and `streamRequest` functions to gracefully handle network errors and non-JSON responses.
    * In `backend/server.js`, ensure that all promises have proper error handling to prevent unhandled promise rejections.

3. **Code Quality:**
    * In `frontend/main.js`, refactor the `standardRequest` and `streamRequest` functions to reduce code duplication.
    * In `backend/server.js`, move the hardcoded `MIDDLE_OUT_THRESHOLD` to an environment variable.
    * In `backend/__tests__/server.test.js`, expand the test suite to cover more edge cases and error conditions.

**Files:**

* `backend/server.js`
* `frontend/main.js`
* `backend/__tests__/server.test.js`

Implement the necessary changes to address all the issues identified.
