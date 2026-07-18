/**
 * Validates req.body / req.query / req.params against Zod schemas and
 * replaces them with the parsed (typed + defaulted) result.
 *
 * Usage: router.post('/x', validate({ body: createXSchema }), controller)
 */
function validate(schemas) {
  return (req, res, next) => {
    if (schemas.body) req.body = schemas.body.parse(req.body);
    if (schemas.query) req.query = schemas.query.parse(req.query);
    if (schemas.params) req.params = schemas.params.parse(req.params);
    next();
  };
}

module.exports = validate;
