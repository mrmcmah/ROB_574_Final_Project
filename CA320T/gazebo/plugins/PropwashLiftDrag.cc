#include <cmath>
#include <string>
#include <vector>

#include <gz/math/Vector3.hh>
#include <gz/plugin/Register.hh>
#include <gz/sim/Joint.hh>
#include <gz/sim/Link.hh>
#include <gz/sim/Model.hh>
#include <gz/sim/System.hh>
#include <gz/sim/Util.hh>
#include <gz/common/Console.hh>
#include <sdf/Element.hh>

namespace ca320t
{
using gz::math::Vector3d;

struct Rotor {
	std::string joint_name;
	gz::sim::Entity joint{gz::sim::kNullEntity};
	double motor_constant{0.0};
	double slowdown{1.0};
	double disk_area{0.0};
};

struct Surface {
	std::string name;
	Vector3d cp;
	Vector3d forward{0, 0, 1};
	Vector3d upward{-1, 0, 0};
	Vector3d span;
	double area{0.0};
	double cl0{0.0};
	double cla{3.0};
	double cd0{0.02};
	double k{0.15};
	double alpha_stall{0.35};
	std::string control_joint_name;
	gz::sim::Entity control_joint{gz::sim::kNullEntity};
	double tau{1.0};
	int rotor{-1};
	double wash_fraction{0.0};
	double wash_gain{1.0};
};

template<typename T>
T get(const sdf::ElementPtr &e, const std::string &key, T def)
{
	return e->HasElement(key) ? e->Get<T>(key) : def;
}

class PropwashLiftDrag : public gz::sim::System, public gz::sim::ISystemConfigure, public gz::sim::ISystemPreUpdate
{
public:
	void Configure(const gz::sim::Entity &entity, const std::shared_ptr<const sdf::Element> &sdf_const,
		       gz::sim::EntityComponentManager &ecm, gz::sim::EventManager &) override
	{
		_model = gz::sim::Model(entity);
		auto sdf = sdf_const->Clone();
		_link_name = get<std::string>(sdf, "link_name", "base_link");
		_rho = get<double>(sdf, "air_density", 1.225);

		for (auto e = sdf->FindElement("rotor"); e; e = e->GetNextElement("rotor")) {
			Rotor r;
			r.joint_name = e->Get<std::string>("joint");
			r.motor_constant = e->Get<double>("motor_constant");
			r.slowdown = get<double>(e, "slowdown", 1.0);
			const double radius = e->Get<double>("radius");
			r.disk_area = M_PI * radius * radius;
			_rotors.push_back(r);
		}

		for (auto e = sdf->FindElement("surface"); e; e = e->GetNextElement("surface")) {
			Surface s;
			s.name = get<std::string>(e, "name", "surface");
			s.cp = e->Get<Vector3d>("cp");
			s.forward = get<Vector3d>(e, "forward", s.forward).Normalized();
			s.upward = get<Vector3d>(e, "upward", s.upward).Normalized();
			s.span = s.forward.Cross(s.upward).Normalized();
			s.area = e->Get<double>("area");
			s.cl0 = get<double>(e, "cl0", s.cl0);
			s.cla = get<double>(e, "cla", s.cla);
			s.cd0 = get<double>(e, "cd0", s.cd0);
			s.k = get<double>(e, "k", s.k);
			s.alpha_stall = get<double>(e, "alpha_stall", s.alpha_stall);
			s.control_joint_name = get<std::string>(e, "control_joint", "");
			s.tau = get<double>(e, "control_tau", s.tau);
			s.rotor = get<int>(e, "rotor", -1);
			s.wash_fraction = get<double>(e, "wash_fraction", 0.0);
			s.wash_gain = get<double>(e, "wash_gain", 1.0);
			_surfaces.push_back(s);
		}

		resolveEntities(ecm);
	}

	void PreUpdate(const gz::sim::UpdateInfo &info, gz::sim::EntityComponentManager &ecm) override
	{
		if (info.paused) {
			return;
		}

		if (!_ready && !resolveEntities(ecm)) {
			return;
		}

		const auto pose = _link.WorldPose(ecm);

		if (!pose) {
			return;
		}

		for (const auto &s : _surfaces) {
			const auto v_cp = _link.WorldLinearVelocity(ecm, s.cp);

			if (!v_cp) {
				continue;
			}

			const Vector3d v_air = pose->Rot().RotateVectorReverse(-*v_cp);
			const double delta = controlAngle(ecm, s);
			Vector3d force = (1.0 - s.wash_fraction) * surfaceForce(s, v_air, delta);

			if (s.wash_fraction > 0.0) {
				const Vector3d v_wash = v_air - s.forward * slipstreamIncrement(ecm, s, v_air);
				force += s.wash_fraction * surfaceForce(s, v_wash, delta);
			}

			_link.AddWorldForce(ecm, pose->Rot().RotateVector(force), s.cp);
		}
	}

private:
	bool resolveEntities(gz::sim::EntityComponentManager &ecm)
	{
		_link = gz::sim::Link(_model.LinkByName(ecm, _link_name));

		if (!_link.Valid(ecm)) {
			return false;
		}

		_link.EnableVelocityChecks(ecm, true);

		for (auto &r : _rotors) {
			r.joint = _model.JointByName(ecm, r.joint_name);

			if (r.joint == gz::sim::kNullEntity) {
				return false;
			}

			gz::sim::Joint(r.joint).EnableVelocityCheck(ecm, true);
		}

		for (auto &s : _surfaces) {
			if (!s.control_joint_name.empty()) {
				s.control_joint = _model.JointByName(ecm, s.control_joint_name);

				if (s.control_joint == gz::sim::kNullEntity) {
					return false;
				}

				gz::sim::Joint(s.control_joint).EnablePositionCheck(ecm, true);
			}
		}

		_ready = true;
		return true;
	}

	double controlAngle(const gz::sim::EntityComponentManager &ecm, const Surface &s) const
	{
		if (s.control_joint == gz::sim::kNullEntity) {
			return 0.0;
		}

		const auto pos = gz::sim::Joint(s.control_joint).Position(ecm);
		return (pos && !pos->empty()) ? pos->front() : 0.0;
	}

	// Actuator-disk slipstream: far-wake speed sqrt(Va^2 + 2T/(rho A)), axial inflow clamped at 0
	// because momentum theory does not hold for flow arriving from the tail.
	double slipstreamIncrement(const gz::sim::EntityComponentManager &ecm, const Surface &s, const Vector3d &v_air) const
	{
		if (s.rotor < 0 || s.rotor >= static_cast<int>(_rotors.size())) {
			return 0.0;
		}

		const Rotor &r = _rotors[s.rotor];
		const auto vel = gz::sim::Joint(r.joint).Velocity(ecm);

		if (!vel || vel->empty()) {
			return 0.0;
		}

		const double omega = std::abs(vel->front()) * r.slowdown;
		const double thrust = r.motor_constant * omega * omega;
		const double va = std::max(0.0, -v_air.Dot(s.forward));
		const double v_far = std::sqrt(va * va + 2.0 * thrust / (_rho * r.disk_area));
		return s.wash_gain * (v_far - va);
	}

	// Linear lift below stall blended into a flat plate above it, so any angle of attack is valid in hover.
	Vector3d surfaceForce(const Surface &s, const Vector3d &v_air, double delta) const
	{
		const Vector3d v = v_air - s.span * v_air.Dot(s.span);
		const double speed = v.Length();

		if (speed < 1e-3) {
			return Vector3d::Zero;
		}

		const double alpha = std::atan2(v.Dot(s.upward), -v.Dot(s.forward)) - s.tau * delta;
		const double a = std::atan2(std::sin(alpha), std::cos(alpha));
		const double cl_lin = s.cl0 + s.cla * a;
		const double cl_plate = 2.0 * std::sin(a) * std::cos(a);
		const double cd_plate = s.cd0 + 2.0 * std::sin(a) * std::sin(a);
		const double w = 1.0 / (1.0 + std::exp(30.0 * (std::abs(a) - s.alpha_stall)));
		const double cl = w * cl_lin + (1.0 - w) * cl_plate;
		const double cd = w * (s.cd0 + s.k * cl_lin * cl_lin) + (1.0 - w) * cd_plate;

		const Vector3d drag_dir = v / speed;
		const Vector3d lift_dir = drag_dir.Cross(s.span);
		const double q = 0.5 * _rho * speed * speed;
		return q * s.area * (cl * lift_dir + cd * drag_dir);
	}

	gz::sim::Model _model{gz::sim::kNullEntity};
	gz::sim::Link _link{gz::sim::kNullEntity};
	std::string _link_name;
	double _rho{1.225};
	std::vector<Rotor> _rotors;
	std::vector<Surface> _surfaces;
	bool _ready{false};
};
}

GZ_ADD_PLUGIN(ca320t::PropwashLiftDrag, gz::sim::System, gz::sim::ISystemConfigure, gz::sim::ISystemPreUpdate)
GZ_ADD_PLUGIN_ALIAS(ca320t::PropwashLiftDrag, "ca320t::PropwashLiftDrag")
