function fff(d) {
  var __t,
    __p = "",
    __e = _.escape;
    
  __p +=
    __e(d.v1) +
    " " +
    __e(d.v2) +
    " " +
    __e(d.v3) +
    " " +
    __e(d.v4) +
    " " +
    __e(d.v5) +
    " " +
    __e(d.v6) +
    "\\n" +
    ((__t = d.r1) == null ? "" : __t) +
    " " +
    ((__t = d.r2) == null ? "" : __t) +
    " " +
    ((__t = d.r3) == null ? "" : __t) +
    " " +
    ((__t = d.r4) == null ? "" : __t) +
    " " +
    ((__t = d.r5) == null ? "" : __t) +
    " " +
    ((__t = d.r6) == null ? "" : __t) +
    "\\n";
  for (var k = 0; k < 6; k++) {
    __p += "\\n  ";
    d.items.forEach(function (item) {
      __p += "\\n    Item: " + __e(item) + "\\n  ";
    });
    __p += "\\n";
  }

  return __p;
}
