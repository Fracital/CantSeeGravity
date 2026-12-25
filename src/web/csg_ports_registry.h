#ifndef CSG_PORTS_REGISTRY_H
#define CSG_PORTS_REGISTRY_H

#include "csg_uikit.h"
#include "csg_vdom.h"

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Registers all 10 ported UIKit surfaces (surface IDs 10..19) into the static
 * zero-alloc VDOM surface registry via csg_vdom_register_surface().
 * Returns the number of registered port surfaces (10).
 */
uint32_t csg_web_register_all_ports(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_PORTS_REGISTRY_H */
